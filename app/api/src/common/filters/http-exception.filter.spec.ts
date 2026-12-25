import {
  BadRequestException,
  HttpStatus,
  type ArgumentsHost,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { HttpExceptionFilter } from './http-exception.filter.js';

/** Builds a mock ArgumentsHost capturing response status and JSON payload. */
function makeHost() {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe('HttpExceptionFilter', () => {
  const filter = new HttpExceptionFilter();

  it('sanitizes unexpected runtime errors to generic 500 without leaking messages', () => {
    const { host, status, json } = makeHost();
    filter.catch(new Error('SELECT * FROM "User" secret error'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(json).toHaveBeenCalledWith({
      success: false,
      message: 'Internal server error',
      data: null,
    });
  });

  it('maps Prisma P2002 unique violations to 409 Conflict', () => {
    const { host, status, json } = makeHost();
    const prismaError = Object.assign(new Error('Unique constraint failed'), {
      code: 'P2002',
    });
    filter.catch(prismaError, host);

    expect(status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(json).toHaveBeenCalledWith({
      success: false,
      message: 'A record with this unique value already exists',
      data: null,
    });
  });

  it('maps Prisma P2025 missing record errors to 404 Not Found', () => {
    const { host, status, json } = makeHost();
    const prismaError = Object.assign(new Error('Record not found'), {
      code: 'P2025',
    });
    filter.catch(prismaError, host);

    expect(status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    expect(json).toHaveBeenCalledWith({
      success: false,
      message: 'Resource not found',
      data: null,
    });
  });

  it('formats validation array errors from HttpException', () => {
    const { host, status, json } = makeHost();
    filter.catch(new BadRequestException(['email must be an email']), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(json).toHaveBeenCalledWith({
      success: false,
      message: 'Validation failed',
      data: null,
      errors: ['email must be an email'],
    });
  });
});
