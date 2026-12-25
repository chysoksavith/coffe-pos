import {
  ForbiddenException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

/** Builds a minimal ExecutionContext wrapper around a mock HTTP request. */
function makeContext(request: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  let jwtService: { verifyAsync: ReturnType<typeof vi.fn> };
  let prisma: { user: { findUnique: ReturnType<typeof vi.fn> } };
  let guard: JwtAuthGuard;

  beforeEach(() => {
    jwtService = { verifyAsync: vi.fn() };
    prisma = { user: { findUnique: vi.fn() } };
    guard = new JwtAuthGuard(
      jwtService as unknown as JwtService,
      prisma as unknown as PrismaService,
    );
  });

  it('rejects requests without a Bearer token', async () => {
    const ctx = makeContext({ headers: {} });
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects disabled accounts with ForbiddenException', async () => {
    jwtService.verifyAsync.mockResolvedValue({ sub: 'u1', email: 'a@b.com' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'a@b.com',
      name: 'Disabled',
      phone: null,
      avatarUrl: null,
      isActive: false,
      role: { id: 'r1', name: 'cashier', label: 'Cashier', permissions: [] },
    });

    const ctx = makeContext({ headers: { authorization: 'Bearer tok' } });
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('attaches authenticated user with flattened permissions', async () => {
    jwtService.verifyAsync.mockResolvedValue({ sub: 'u1', email: 'a@b.com' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'a@b.com',
      name: 'Alice',
      phone: '012345678',
      avatarUrl: null,
      isActive: true,
      role: {
        id: 'r1',
        name: 'cashier',
        label: 'Cashier',
        permissions: [
          { permission: { key: 'order:create' } },
          { permission: { key: 'shift:manage' } },
        ],
      },
    });

    const req: Record<string, unknown> = {
      headers: { authorization: 'Bearer valid-token' },
    };
    const allowed = await guard.canActivate(makeContext(req));

    expect(allowed).toBe(true);
    expect(req.user).toEqual({
      id: 'u1',
      email: 'a@b.com',
      name: 'Alice',
      phone: '012345678',
      avatarUrl: null,
      isActive: true,
      role: { id: 'r1', name: 'cashier', label: 'Cashier' },
      permissions: ['order:create', 'shift:manage'],
      branches: [],
      impersonatedBy: null,
    });
  });
});
