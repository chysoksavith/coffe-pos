import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { BranchesService } from './branches.service.js';

const SUPER_ADMIN: AuthenticatedUser = {
  id: 'u-super',
  email: 'superadmin@superadmin.com',
  name: 'Super Admin',
  phone: null,
  avatarUrl: null,
  isActive: true,
  role: { id: 'r-super', name: 'super-admin', label: 'Super Admin' },
  permissions: [],
  branches: [],
};

const BRANCH_MANAGER: AuthenticatedUser = {
  id: 'u-mgr',
  email: 'mgr@coffepos.local',
  name: 'Manager',
  phone: null,
  avatarUrl: null,
  isActive: true,
  role: { id: 'r-mgr', name: 'branch-manager', label: 'Branch Manager' },
  permissions: ['branch:read', 'branch:manage'],
  branches: [
    {
      id: 'b1',
      code: 'HQ-01',
      name: 'Main Branch',
      isDefault: true,
      isActive: true,
    },
  ],
};

describe('BranchesService', () => {
  let prisma: {
    branch: {
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };
  let service: BranchesService;

  beforeEach(() => {
    prisma = {
      branch: {
        findMany: vi.fn(),
        count: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      $transaction: vi.fn((cb: (tx: unknown) => unknown) => cb(prisma)),
    };
    service = new BranchesService(prisma as unknown as PrismaService);
  });

  it('returns all branches for super-admin without id filtering', async () => {
    prisma.branch.findMany.mockResolvedValue([
      { id: 'b1', code: 'HQ-01', name: 'Main' },
      { id: 'b2', code: 'PP-02', name: 'BKK1' },
    ]);
    prisma.branch.count.mockResolvedValue(2);

    const res = await service.listBranches(
      { page: 1, limit: 20, skip: 0 },
      SUPER_ADMIN,
    );

    expect(res.total).toBe(2);
    expect(prisma.branch.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {},
      }),
    );
  });

  it('returns all active branches in listMyBranches for super-admin', async () => {
    prisma.branch.findMany.mockResolvedValue([
      { id: 'b1', code: 'HQ-01', name: 'Main', isActive: true },
      { id: 'b2', code: 'PP-02', name: 'BKK1', isActive: true },
    ]);

    const res = await service.listMyBranches(SUPER_ADMIN);

    expect(res).toHaveLength(2);
    expect(prisma.branch.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { isActive: true },
      }),
    );
  });

  it('normalizes branch code to uppercase and rejects duplicates on create', async () => {
    prisma.branch.findUnique.mockResolvedValue({ id: 'b1' });

    await expect(
      service.createBranch({ code: ' hq-01 ', name: 'Duplicate' }),
    ).rejects.toThrow(ConflictException);
    expect(prisma.branch.findUnique).toHaveBeenCalledWith({
      where: { code: 'HQ-01' },
      select: { id: true },
    });
  });

  it('blocks branch-scoped manager from reading an unassigned branch', async () => {
    await expect(service.getBranchById('b2', BRANCH_MANAGER)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('prevents deleting a branch that still has assigned staff', async () => {
    prisma.branch.findUnique.mockResolvedValue({
      id: 'b1',
      _count: { users: 2 },
    });

    await expect(service.deleteBranch('b1', SUPER_ADMIN)).rejects.toThrow(
      ConflictException,
    );
  });

  it('throws NotFoundException when branch does not exist', async () => {
    prisma.branch.findUnique.mockResolvedValue(null);

    await expect(service.getBranchById('missing', SUPER_ADMIN)).rejects.toThrow(
      NotFoundException,
    );
  });
});
