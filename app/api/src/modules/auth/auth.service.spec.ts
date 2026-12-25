import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import argon2 from 'argon2';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  let prisma: {
    user: {
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    role: {
      findFirst: ReturnType<typeof vi.fn>;
    };
  };
  let jwtService: { signAsync: ReturnType<typeof vi.fn> };
  let service: AuthService;

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      role: {
        findFirst: vi.fn(),
      },
    };
    jwtService = { signAsync: vi.fn().mockResolvedValue('signed-jwt') };
    service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService as unknown as JwtService,
    );
  });

  it('rejects duplicate emails on register', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u1' });

    await expect(
      service.register({
        name: 'Alice',
        email: 'alice@coffepos.local',
        password: 'Password123!',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('registers a user with the default role and returns accessToken', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.role.findFirst.mockResolvedValue({ id: 'role-cashier' });
    prisma.user.create.mockResolvedValue({
      id: 'u2',
      email: 'cashier@coffepos.local',
      name: 'Bob',
      phone: '012345678',
      avatarUrl: null,
      isActive: true,
      role: {
        id: 'role-cashier',
        name: 'cashier',
        label: 'Cashier',
        permissions: [{ permission: { key: 'order:create' } }],
      },
    });

    const result = await service.register({
      name: '  Bob  ',
      email: 'CASHIER@coffepos.local',
      password: 'Password123!',
      phone: '012345678',
    });

    expect(result.accessToken).toBe('signed-jwt');
    expect(result.user.email).toBe('cashier@coffepos.local');
    expect(result.user.permissions).toEqual(['order:create']);
  });

  it('rejects login when password is invalid', async () => {
    const hash = await argon2.hash('CorrectPass123!');
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'admin@coffepos.local',
      name: 'Admin',
      phone: null,
      avatarUrl: null,
      isActive: true,
      passwordHash: hash,
      role: { id: 'r1', name: 'admin', label: 'Admin', permissions: [] },
    });

    await expect(
      service.login({
        email: 'admin@coffepos.local',
        password: 'WrongPassword!',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects login for disabled accounts', async () => {
    const hash = await argon2.hash('CorrectPass123!');
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'disabled@coffepos.local',
      name: 'Disabled',
      phone: null,
      avatarUrl: null,
      isActive: false,
      passwordHash: hash,
      role: { id: 'r1', name: 'cashier', label: 'Cashier', permissions: [] },
    });

    await expect(
      service.login({
        email: 'disabled@coffepos.local',
        password: 'CorrectPass123!',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('uses 1d token expiry when rememberMe is false', async () => {
    const hash = await argon2.hash('CorrectPass123!');
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'admin@coffepos.local',
      name: 'Admin',
      phone: null,
      avatarUrl: null,
      isActive: true,
      passwordHash: hash,
      role: {
        id: 'r1',
        name: 'admin',
        label: 'Admin',
        permissions: [{ permission: { key: 'user:manage' } }],
      },
    });
    prisma.user.update.mockResolvedValue({});

    const result = await service.login({
      email: 'admin@coffepos.local',
      password: 'CorrectPass123!',
      rememberMe: false,
    });

    expect(jwtService.signAsync).toHaveBeenCalledWith(
      { sub: 'u1', email: 'admin@coffepos.local' },
      { expiresIn: '1d' },
    );
    expect(result.user.permissions).toEqual(['user:manage']);
  });

  it('issues a 2h signed impersonation token with impersonatedBy claim', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u-cashier',
      email: 'cashier@coffepos.local',
      name: 'Cashier A',
      phone: null,
      avatarUrl: null,
      isActive: true,
      role: {
        id: 'r-cashier',
        name: 'cashier',
        label: 'Cashier',
        permissions: [{ permission: { key: 'branch:read' } }],
      },
      branches: [
        {
          isDefault: true,
          branch: { id: 'b1', code: 'HQ-01', name: 'Main', isActive: true },
        },
      ],
    });

    const actor = {
      id: 'u-super',
      email: 'superadmin@superadmin.com',
      name: 'Super Admin',
      phone: null,
      avatarUrl: null,
      isActive: true,
      role: { id: 'r-super', name: 'super-admin', label: 'Super Admin' },
      permissions: [],
      branches: [],
      impersonatedBy: null,
    };

    const result = await service.impersonateUser('u-cashier', actor);

    expect(jwtService.signAsync).toHaveBeenCalledWith(
      {
        sub: 'u-cashier',
        email: 'cashier@coffepos.local',
        impersonatedBy: 'u-super',
      },
      { expiresIn: '2h' },
    );
    expect(result.user.impersonatedBy).toEqual({
      id: 'u-super',
      email: 'superadmin@superadmin.com',
      name: 'Super Admin',
    });
  });

  it('blocks nested impersonation', async () => {
    const impersonatedActor = {
      id: 'u-cashier',
      email: 'cashier@coffepos.local',
      name: 'Cashier A',
      phone: null,
      avatarUrl: null,
      isActive: true,
      role: { id: 'r-cashier', name: 'cashier', label: 'Cashier' },
      permissions: ['user:manage'],
      branches: [],
      impersonatedBy: {
        id: 'u-super',
        email: 'superadmin@superadmin.com',
        name: 'Super Admin',
      },
    };

    await expect(
      service.impersonateUser('u-other', impersonatedActor),
    ).rejects.toThrow(BadRequestException);
  });
});
