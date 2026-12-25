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
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'u1',
      email: 'a@b.com',
      tv: 0,
    });
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'a@b.com',
      name: 'Disabled',
      phone: null,
      avatarUrl: null,
      isActive: false,
      tokenVersion: 0,
      role: { id: 'r1', name: 'cashier', label: 'Cashier', permissions: [] },
      branches: [],
    });

    const ctx = makeContext({ headers: { authorization: 'Bearer tok' } });
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('rejects revoked JWTs whose tokenVersion does not match the database', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'u1',
      email: 'a@b.com',
      tv: 1,
    });
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'a@b.com',
      name: 'Alice',
      phone: null,
      avatarUrl: null,
      isActive: true,
      tokenVersion: 2,
      role: { id: 'r1', name: 'cashier', label: 'Cashier', permissions: [] },
      branches: [],
    });

    const ctx = makeContext({ headers: { authorization: 'Bearer old-tok' } });
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects impersonation tokens when impersonator tokenVersion was revoked', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'u-cashier',
      email: 'c@b.com',
      tv: 0,
      impersonatedBy: 'u-admin',
      impersonatorTv: 0,
    });
    prisma.user.findUnique
      .mockResolvedValueOnce({
        id: 'u-cashier',
        email: 'c@b.com',
        name: 'Cashier',
        phone: null,
        avatarUrl: null,
        isActive: true,
        tokenVersion: 0,
        role: { id: 'r1', name: 'cashier', label: 'Cashier', permissions: [] },
        branches: [],
      })
      .mockResolvedValueOnce({
        id: 'u-admin',
        email: 'admin@b.com',
        name: 'Admin',
        isActive: true,
        tokenVersion: 1,
        role: {
          name: 'super-admin',
          permissions: [],
        },
      });

    const ctx = makeContext({ headers: { authorization: 'Bearer imp-tok' } });
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('attaches authenticated user with flattened permissions', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'u1',
      email: 'a@b.com',
      tv: 0,
    });
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'a@b.com',
      name: 'Alice',
      phone: '012345678',
      avatarUrl: null,
      isActive: true,
      tokenVersion: 0,
      role: {
        id: 'r1',
        name: 'cashier',
        label: 'Cashier',
        permissions: [
          { permission: { key: 'branch:read' } },
          { permission: { key: 'menu:read' } },
        ],
      },
      branches: [],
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
      permissions: ['branch:read', 'menu:read'],
      branches: [],
      impersonatedBy: null,
    });
  });
});
