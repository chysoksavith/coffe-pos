import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { RolesService } from './roles.service.js';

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
      $transaction: vi.fn(),
    };
    service = new RolesService(prisma as unknown as PrismaService);
  });

  it('groups permissions by resource group', async () => {
    prisma.permission.findMany.mockResolvedValue([
      { id: 'p1', key: 'order:create', group: 'orders', description: 'Create' },
      { id: 'p2', key: 'order:read', group: 'orders', description: 'Read' },
      { id: 'p3', key: 'user:read', group: 'users', description: 'Read' },
    ]);

    const result = await service.listPermissionsGrouped();
    expect(result).toHaveLength(2);
    expect(result[0]?.group).toBe('orders');
    expect(result[0]?.permissions).toHaveLength(2);
    expect(result[1]?.group).toBe('users');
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
