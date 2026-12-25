import {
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
});
