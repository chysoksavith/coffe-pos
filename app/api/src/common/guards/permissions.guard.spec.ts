import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PermissionsGuard } from './permissions.guard.js';

/** Builds a minimal ExecutionContext with a mock authenticated user. */
function makeContext(user?: {
  role?: { name: string };
  permissions?: string[];
}): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

describe('PermissionsGuard', () => {
  let reflector: { getAllAndOverride: ReturnType<typeof vi.fn> };
  let guard: PermissionsGuard;

  beforeEach(() => {
    reflector = { getAllAndOverride: vi.fn() };
    guard = new PermissionsGuard(reflector as unknown as Reflector);
  });

  it('allows routes with no required permissions', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    expect(guard.canActivate(makeContext())).toBe(true);
  });

  it('always allows super-admin regardless of permission list', () => {
    reflector.getAllAndOverride.mockReturnValue(['role:manage', 'user:manage']);
    expect(
      guard.canActivate(
        makeContext({ role: { name: 'super-admin' }, permissions: [] }),
      ),
    ).toBe(true);
  });

  it('rejects users missing any required permission', () => {
    reflector.getAllAndOverride.mockReturnValue(['user:read', 'user:manage']);
    expect(() =>
      guard.canActivate(
        makeContext({ role: { name: 'cashier' }, permissions: ['user:read'] }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('allows users holding all required permissions', () => {
    reflector.getAllAndOverride.mockReturnValue(['order:read', 'order:create']);
    expect(
      guard.canActivate(
        makeContext({
          role: { name: 'cashier' },
          permissions: ['order:read', 'order:create', 'shift:manage'],
        }),
      ),
    ).toBe(true);
  });
});
