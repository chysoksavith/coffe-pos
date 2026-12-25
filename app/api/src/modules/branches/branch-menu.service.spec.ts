import { ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import { BranchMenuService } from './branch-menu.service.js';

const branchAUser: AuthenticatedUser = {
  id: 'u-branch-a',
  email: 'manager@branch-a.local',
  name: 'Branch A Manager',
  phone: null,
  avatarUrl: null,
  isActive: true,
  role: { id: 'r-mgr', name: 'branch-manager', label: 'Branch Manager' },
  permissions: ['branch:read', 'menu:read', 'menu:manage'],
  branches: [
    { id: 'branch-a', code: 'BR-A', name: 'Branch A', isDefault: true },
  ],
};

describe('BranchMenuService', () => {
  const prisma = {
    branch: { findUnique: vi.fn() },
    category: { findMany: vi.fn() },
    product: { findMany: vi.fn(), findUnique: vi.fn() },
    branchProduct: { upsert: vi.fn() },
  };

  let service: BranchMenuService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new BranchMenuService(prisma as never);
  });

  it('blocks Branch A user from reading Branch B menu', async () => {
    await expect(
      service.getBranchMenu('branch-b', {}, branchAUser),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.branch.findUnique).not.toHaveBeenCalled();
  });

  it('blocks Branch A user from overriding a product in Branch B', async () => {
    await expect(
      service.upsertBranchProduct(
        'branch-b',
        'prod-1',
        { priceCentsOverride: 325 },
        branchAUser,
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.branchProduct.upsert).not.toHaveBeenCalled();
  });

  it('merges per-branch price override and availability flags cleanly', async () => {
    prisma.branch.findUnique.mockResolvedValue({
      id: 'branch-a',
      code: 'BR-A',
      name: 'Branch A',
      currency: 'USD',
      exchangeRateKhr: 4100,
      taxRateBps: 0,
    });
    prisma.category.findMany.mockResolvedValue([
      { id: 'cat-1', nameEn: 'Coffee', nameKm: null, icon: null, sortOrder: 1, isActive: true },
    ]);
    prisma.product.findMany.mockResolvedValue([
      {
        id: 'prod-1',
        sku: 'COF-LATTE',
        nameEn: 'Latte',
        basePriceCents: 250,
        branchProducts: [
          {
            branchId: 'branch-a',
            productId: 'prod-1',
            isAvailable: true,
            outOfStock: false,
            priceCentsOverride: 290,
          },
        ],
      },
      {
        id: 'prod-2',
        sku: 'COF-AMER',
        nameEn: 'Americano',
        basePriceCents: 200,
        branchProducts: [
          {
            branchId: 'branch-a',
            productId: 'prod-2',
            isAvailable: false,
            outOfStock: true,
            priceCentsOverride: null,
          },
        ],
      },
    ]);

    const menu = await service.getBranchMenu(
      'branch-a',
      { onlyAvailable: true },
      branchAUser,
    );

    expect(menu.items).toHaveLength(1);
    expect(menu.items[0]?.effectivePriceCents).toBe(290);
    expect(menu.items[0]?.hasOverride).toBe(true);
  });
});
