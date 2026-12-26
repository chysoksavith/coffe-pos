import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
  Optional,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ErrorLogsService } from '../../modules/error-logs/error-logs.service.js';
import { sendError } from '../utils/api-response.js';

interface PrismaLikeError extends Error {
  code?: string;
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  constructor(
    @Optional() private readonly errorLogsService?: ErrorLogsService,
  ) {}

  /** Converts HTTP, Prisma, and unexpected errors into sanitized JSON error responses. */
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const request =
      typeof ctx.getRequest === 'function' ? ctx.getRequest<Request>() : undefined;
    const response = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';
    let errors: unknown;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();

      if (typeof body === 'string') {
        message = body;
      } else if (typeof body === 'object' && body !== null) {
        const record = body as Record<string, unknown>;
        if (Array.isArray(record.message)) {
          message = 'Validation failed';
          errors = record.message;
        } else if (typeof record.message === 'string') {
          message = record.message;
        }
      }
    } else if (this.isPrismaError(exception)) {
      const mapped = this.mapPrismaError(exception.code);
      if (mapped) {
        status = mapped.status;
        message = mapped.message;
      } else {
        this.logger.error(
          `Unhandled Prisma error (${exception.code ?? 'unknown'})`,
          exception.stack,
        );
      }
    } else if (exception instanceof Error) {
      this.logger.error(exception.message, exception.stack);
    } else {
      this.logger.error('Unhandled non-Error exception', String(exception));
    }

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR && this.errorLogsService) {
      const errorObj = exception instanceof Error ? exception : null;
      const actor = (request as { user?: { id?: string; sub?: string } } | undefined)?.user;
      void this.errorLogsService
        .recordError({
          source: 'API',
          level: 'ERROR',
          statusCode: status,
          method: request?.method,
          path: request?.originalUrl ?? request?.url,
          message: errorObj?.message || message,
          stack: errorObj?.stack,
          userId: actor?.id ?? actor?.sub,
        })
        .catch(() => undefined);
    }

    response.status(status).json(sendError(message, errors));
  }

  /** Checks whether an unknown error exposes a Prisma P-series error code. */
  private isPrismaError(exception: unknown): exception is PrismaLikeError {
    return (
      exception instanceof Error &&
      typeof (exception as PrismaLikeError).code === 'string' &&
      /^P\d{4}$/.test((exception as PrismaLikeError).code!)
    );
  }

  /** Maps common Prisma constraint/record errors to safe HTTP status codes. */
  private mapPrismaError(
    code?: string,
  ): { status: number; message: string } | null {
    switch (code) {
      case 'P2002':
        return {
          status: HttpStatus.CONFLICT,
          message: 'A record with this unique value already exists',
        };
      case 'P2025':
        return {
          status: HttpStatus.NOT_FOUND,
          message: 'Resource not found',
        };
      case 'P2003':
        return {
          status: HttpStatus.CONFLICT,
          message: 'Operation violates a related record constraint',
        };
      default:
        return null;
    }
  }
}
