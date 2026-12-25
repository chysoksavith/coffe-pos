import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { RolesService } from './roles.service.js';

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

const ROLE_ADMIN: AuthenticatedUser = {
  id: 'u-role-admin',
  email: 'roleadmin@coffepos.local',
  name: 'Role Admin',
  phone: null,
  avatarUrl: null,
  isActive: true,
  role: { id: 'r-role-admin', name: 'role-admin', label: 'Role Admin' },
  permissions: ['role:read', 'role:manage', 'branch:read'],
  branches: [],
};

describe('RolesService', () => {
  let prisma: {
    permission: { findMany: ReturnType<typeof vi.fn> };
    role: {
      findMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };
  let service: RolesService;

  beforeEach(() => {
    prisma = {
      permission: { findMany: vi.fn() },
      role: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        delete: vi.fn(),
      },
      $transaction: vi.fn((cb: (tx: unknown) => unknown) => cb(prisma)),
    };
    service = new RolesService(prisma as unknown as PrismaService);
  });

  it('groups permissions by resource group', async () => {
    prisma.permission.findMany.mockResolvedValue([
      { id: 'p1', key: 'menu:read', group: 'menu', description: 'Read' },
      { id: 'p2', key: 'menu:manage', group: 'menu', description: 'Manage' },
      { id: 'p3', key: 'user:read', group: 'users', description: 'Read' },
    ]);

    const result = await service.listPermissionsGrouped();
    expect(result).toHaveLength(2);
    expect(result[0]?.group).toBe('menu');
    expect(result[0]?.permissions).toHaveLength(2);
    expect(result[1]?.group).toBe('users');
  });

  it('blocks non-super-admin from modifying the super-admin role', async () => {
    prisma.role.findUnique.mockResolvedValue({
      id: 'r-super',
      name: 'super-admin',
      isSystem: true,
      permissions: [],
    });

    await expect(
      service.updateRole('r-super', { isDefault: true }, ROLE_ADMIN),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks non-super-admin from granting permissions they do not hold', async () => {
    prisma.role.findUnique.mockResolvedValue(null);
    prisma.permission.findMany.mockResolvedValue([
      { id: 'p-all', key: 'branch:manage_all' },
    ]);

    await expect(
      service.createRole(
        {
          name: 'escalated',
          label: 'Escalated',
          permissionIds: ['p-all'],
        },
        ROLE_ADMIN,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks setting isDefault on a role with management permissions', async () => {
    prisma.role.findUnique.mockResolvedValue(null);
    prisma.permission.findMany.mockResolvedValue([
      { id: 'p-manage', key: 'user:manage' },
    ]);

    await expect(
      service.createRole(
        {
          name: 'bad-default',
          label: 'Bad Default',
          isDefault: true,
          permissionIds: ['p-manage'],
        },
        SUPER_ADMIN,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('prevents deleting system roles', async () => {
    prisma.role.findUnique.mockResolvedValue({
      id: 'r1',
      isSystem: true,
      _count: { users: 0 },
    });

    await expect(service.deleteRole('r1')).rejects.toThrow(BadRequestException);
  });

  it('prevents deleting roles assigned to users', async () => {
    prisma.role.findUnique.mockResolvedValue({
      id: 'r2',
      isSystem: false,
      _count: { users: 3 },
    });

    await expect(service.deleteRole('r2')).rejects.toThrow(ConflictException);
  });

  it('throws NotFoundException when role does not exist', async () => {
    prisma.role.findUnique.mockResolvedValue(null);

    await expect(service.getRoleById('missing')).rejects.toThrow(
      NotFoundException,
    );
  });
});
