import {
  HttpException,
  HttpStatus,
  type ExecutionContext,
} from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import { RATE_LIMIT_KEY } from '../decorators/rate-limit.decorator.js';
import { RateLimitGuard } from './rate-limit.guard.js';

/** Builds a minimal HTTP ExecutionContext for rate-limit testing. */
function makeContext(ip: string) {
  const headers = new Map<string, string>();
  const context = {
    getType: () => 'http',
    getHandler: () => function login() {},
    getClass: () => class AuthController {},
    switchToHttp: () => ({
      getRequest: () => ({ ip }),
      getResponse: () => ({
        setHeader: (key: string, value: string) => headers.set(key, value),
      }),
    }),
  } as unknown as ExecutionContext;
  return { context, headers };
}

describe('RateLimitGuard', () => {
  it('enforces configured request limits and emits rate-limit headers', () => {
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === RATE_LIMIT_KEY ? { limit: 2, ttlMs: 60_000 } : undefined,
      ),
    } as unknown as Reflector;
    const guard = new RateLimitGuard(reflector);

    const first = makeContext('10.0.0.1');
    expect(guard.canActivate(first.context)).toBe(true);
    expect(first.headers.get('X-RateLimit-Remaining')).toBe('1');

    const second = makeContext('10.0.0.1');
    expect(guard.canActivate(second.context)).toBe(true);
    expect(second.headers.get('X-RateLimit-Remaining')).toBe('0');

    const third = makeContext('10.0.0.1');
    try {
      guard.canActivate(third.context);
      expect.unreachable('Expected 429 HttpException');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(
        HttpStatus.TOO_MANY_REQUESTS,
      );
      expect(third.headers.get('Retry-After')).toBeDefined();
    }
  });
});
