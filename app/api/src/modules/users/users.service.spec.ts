import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  let prisma: {
    user: {
      findUnique: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    role: {
      findUnique: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
    };
  };
  let service: UsersService;

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      role: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
      },
    };
    service = new UsersService(prisma as unknown as PrismaService);
  });

  it('blocks self-disable in updateUserStatus', async () => {
    await expect(
      service.updateUserStatus('u1', { isActive: false }, 'u1'),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks demoting the last active admin', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      role: { name: 'admin' },
    });
    prisma.role.findUnique.mockResolvedValue({
      id: 'r-cashier',
      name: 'cashier',
    });
    prisma.user.count.mockResolvedValue(1);

    await expect(
      service.updateUserRole('u1', { roleId: 'r-cashier' }, 'u1'),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects creating a user with an existing email', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u1' });

    await expect(
      service.createUser({
        name: 'Dup',
        email: 'dup@coffepos.local',
        password: 'Password123!',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('throws NotFoundException when resetting password for unknown user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      service.resetUserPassword('missing', { newPassword: 'NewPassword123!' }),
    ).rejects.toThrow(NotFoundException);
  });
});
