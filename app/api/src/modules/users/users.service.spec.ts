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

const ORG_ADMIN: AuthenticatedUser = {
  id: 'u-admin',
  email: 'admin@coffepos.local',
  name: 'Org Admin',
  phone: null,
  avatarUrl: null,
  isActive: true,
  role: { id: 'r-admin', name: 'admin', label: 'Admin' },
  permissions: ['branch:read', 'branch:manage_all', 'user:read', 'user:manage'],
  branches: [
    {
      id: 'branch-a',
      code: 'HQ-01',
      name: 'Main Branch',
      isDefault: true,
      isActive: true,
    },
  ],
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
      findFirst: ReturnType<typeof vi.fn>;
      findUniqueOrThrow: ReturnType<typeof vi.fn>;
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
    userBranch: {
      deleteMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      createMany: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };
  let service: UsersService;

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        findUniqueOrThrow: vi.fn(),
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
      userBranch: {
        deleteMany: vi.fn(),
        findFirst: vi.fn(),
        createMany: vi.fn(),
      },
      $transaction: vi.fn((cb: (tx: unknown) => unknown) => cb(prisma)),
    };
    service = new UsersService(prisma as unknown as PrismaService);
  });

  it('allows super-admin with no explicit branch assignments to list all users across all branches', async () => {
    prisma.user.findMany.mockResolvedValue([]);
    prisma.user.count.mockResolvedValue(0);

    await service.listUsers({ page: 1, limit: 20, skip: 0 }, SUPER_ADMIN);

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {},
      }),
    );
  });

  it('returns uniform 404 when branch-scoped manager fetches a user outside their branch', async () => {
    prisma.user.findFirst.mockResolvedValue(null);

    await expect(
      service.getUserById('u-in-branch-b', BRANCH_A_MANAGER),
    ).rejects.toThrow(NotFoundException);
    expect(prisma.user.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'u-in-branch-b',
          branches: { some: { branchId: { in: ['branch-a'] } } },
        },
      }),
    );
  });

  it('blocks self-disable in updateUserStatus', async () => {
    await expect(
      service.updateUserStatus('u1', { isActive: false }, SUPER_ADMIN),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks demoting the last active admin inside a transaction', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      role: { name: 'admin', permissions: [] },
      branches: [],
    });
    prisma.role.findUnique.mockResolvedValue({
      id: 'r-cashier',
      name: 'cashier',
      permissions: [],
    });
    prisma.user.count.mockResolvedValue(1);

    await expect(
      service.updateUserRole('u1', { roleId: 'r-cashier' }, SUPER_ADMIN),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks non-super-admin from promoting a user to super-admin', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u-staff',
      role: { name: 'cashier', permissions: [] },
      branches: [{ branchId: 'branch-a' }],
    });
    prisma.role.findUnique.mockResolvedValue({
      id: 'r-super',
      name: 'super-admin',
      permissions: [],
    });

    await expect(
      service.updateUserRole('u-staff', { roleId: 'r-super' }, ORG_ADMIN),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks non-super-admin from resetting super-admin password', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      role: { name: 'super-admin', permissions: [] },
      branches: [{ branchId: 'branch-a' }],
    });

    await expect(
      service.resetUserPassword(
        'u1',
        { newPassword: 'HackedPassword123!' },
        ORG_ADMIN,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('increments tokenVersion when resetting a user password', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u-cashier',
      role: { name: 'cashier', permissions: [] },
      branches: [{ branchId: 'branch-a' }],
    });
    prisma.user.update.mockResolvedValue({ id: 'u-cashier' });

    await service.resetUserPassword(
      'u-cashier',
      { newPassword: 'NewPassword123!' },
      SUPER_ADMIN,
    );

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'u-cashier' },
        data: expect.objectContaining({
          tokenVersion: { increment: 1 },
        }),
      }),
    );
  });

  it('preserves out-of-scope branches when branch-scoped manager updates assignUserBranches', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u-floating',
      role: { name: 'cashier', permissions: [] },
      branches: [{ branchId: 'branch-a' }, { branchId: 'branch-b' }],
    });
    prisma.branch.findMany.mockResolvedValue([{ id: 'branch-a' }]);
    prisma.userBranch.findFirst.mockResolvedValue({ branchId: 'branch-b' });
    prisma.user.findUniqueOrThrow.mockResolvedValue({ id: 'u-floating' });

    await service.assignUserBranches(
      'u-floating',
      { branchIds: ['branch-a'] },
      BRANCH_A_MANAGER,
    );

    expect(prisma.userBranch.deleteMany).toHaveBeenCalledWith({
      where: {
        userId: 'u-floating',
        branchId: { in: ['branch-a'] },
      },
    });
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
    prisma.role.findFirst.mockResolvedValue({
      id: 'r-cashier',
      name: 'cashier',
      permissions: [],
    });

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
      role: { name: 'cashier', permissions: [] },
      branches: [{ branchId: 'branch-b' }],
    });

    await expect(
      service.updateUser('u-b', { name: 'Hacked' }, BRANCH_A_MANAGER),
    ).rejects.toThrow(ForbiddenException);
  });
});
