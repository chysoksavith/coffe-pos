import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { UsersService } from './users.service.js';

const SUPER_ADMIN: AuthenticatedUser = {
  id: 'u1',
  email: 'superadmin@superadmin.com',
  name: 'Super Admin',
  phone: null,
  avatarUrl: null,
  isActive: true,
  role: { id: 'r-super', name: 'super-admin', label: 'Super Admin' },
  permissions: [],
  branches: [],
};

const BRANCH_A_MANAGER: AuthenticatedUser = {
  id: 'u-mgr-a',
  email: 'mgr-a@coffepos.local',
  name: 'Branch A Manager',
  phone: null,
  avatarUrl: null,
  isActive: true,
  role: { id: 'r-mgr', name: 'branch-manager', label: 'Branch Manager' },
  permissions: ['user:read', 'user:manage', 'branch:read'],
  branches: [
    {
      id: 'branch-a',
      code: 'BR-A',
      name: 'Branch A',
      isDefault: true,
      isActive: true,
    },
  ],
};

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
    branch: {
      findMany: ReturnType<typeof vi.fn>;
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
      branch: {
        findMany: vi.fn(),
      },
    };
    service = new UsersService(prisma as unknown as PrismaService);
  });

  it('blocks self-disable in updateUserStatus', async () => {
    await expect(
      service.updateUserStatus('u1', { isActive: false }, SUPER_ADMIN),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks demoting the last active admin', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      role: { name: 'admin' },
      branches: [],
    });
    prisma.role.findUnique.mockResolvedValue({
      id: 'r-cashier',
      name: 'cashier',
    });
    prisma.user.count.mockResolvedValue(1);

    await expect(
      service.updateUserRole('u1', { roleId: 'r-cashier' }, SUPER_ADMIN),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects creating a user with an existing email', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u1' });

    await expect(
      service.createUser(
        {
          name: 'Dup',
          email: 'dup@coffepos.local',
          password: 'Password123!',
        },
        SUPER_ADMIN,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('throws NotFoundException when resetting password for unknown user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      service.resetUserPassword(
        'missing',
        { newPassword: 'NewPassword123!' },
        SUPER_ADMIN,
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('blocks Branch A manager from creating a user in Branch B', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.role.findFirst.mockResolvedValue({ id: 'r-cashier' });

    await expect(
      service.createUser(
        {
          name: 'Branch B Cashier',
          email: 'cashier-b@coffepos.local',
          password: 'Password123!',
          branchIds: ['branch-b'],
        },
        BRANCH_A_MANAGER,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks Branch A manager from updating a user assigned only to Branch B', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u-b',
      branches: [{ branchId: 'branch-b' }],
    });

    await expect(
      service.updateUser('u-b', { name: 'Hacked' }, BRANCH_A_MANAGER),
    ).rejects.toThrow(ForbiddenException);
  });
});
