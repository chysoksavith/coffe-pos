import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { ActivityLogsService } from '../activity-logs/activity-logs.service.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import { assertBranchAccess } from '../../common/utils/branch-access.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { BranchMenuQueryDto } from './dto/branch-menu-query.dto.js';
import type { UpdateBranchProductDto } from './dto/update-branch-product.dto.js';

@Injectable()
export class BranchMenuService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly activityLogsService?: ActivityLogsService,
  ) {}

  /** Returns the branch-scoped merged menu catalog with per-branch availability and price overrides. */
  async getBranchMenu(
    branchId: string,
    query: BranchMenuQueryDto,
    actor: AuthenticatedUser,
  ) {
    assertBranchAccess(actor, branchId);

    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: {
        id: true,
        code: true,
        name: true,
        currency: true,
        exchangeRateKhr: true,
        taxRateBps: true,
      },
    });
    if (!branch) {
      throw new NotFoundException('Branch not found');
    }

    const productWhere: Prisma.ProductWhereInput = {};
    if (!query.includeInactive) {
      productWhere.isActive = true;
      productWhere.category = { isActive: true };
    }
    if (query.categoryId) {
      productWhere.categoryId = query.categoryId;
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      productWhere.OR = [
        { sku: { contains: term, mode: 'insensitive' } },
        { nameEn: { contains: term, mode: 'insensitive' } },
        { nameKm: { contains: term, mode: 'insensitive' } },
      ];
    }
    if (query.onlyAvailable) {
      productWhere.NOT = {
        branchProducts: {
          some: {
            branchId,
            OR: [{ isAvailable: false }, { outOfStock: true }],
          },
        },
      };
    }

    const [categories, products] = await Promise.all([
      this.prisma.category.findMany({
        where: query.includeInactive ? undefined : { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
        select: {
          id: true,
          nameEn: true,
          nameKm: true,
          icon: true,
          sortOrder: true,
          isActive: true,
        },
      }),
      this.prisma.product.findMany({
        where: productWhere,
        orderBy: [{ category: { sortOrder: 'asc' } }, { nameEn: 'asc' }],
        include: {
          category: {
            select: { id: true, nameEn: true, nameKm: true, icon: true },
          },
          variants: {
            orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
          },
          modifierGroups: {
            orderBy: { sortOrder: 'asc' },
            include: {
              group: {
                include: {
                  options: {
                    where: { isActive: true },
                    orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
                  },
                },
              },
            },
          },
          branchProducts: {
            where: { branchId },
            take: 1,
          },
        },
      }),
    ]);

    const items = products.map((product) => {
      const override = product.branchProducts[0] ?? null;
      const isAvailable = override?.isAvailable ?? true;
      const outOfStock = override?.outOfStock ?? false;
      const priceCentsOverride = override?.priceCentsOverride ?? null;
      const effectivePriceCents =
        priceCentsOverride ?? product.basePriceCents;

      const { branchProducts: _bp, ...rest } = product;
      return {
        ...rest,
        isAvailable,
        outOfStock,
        priceCentsOverride,
        effectivePriceCents,
        hasOverride: Boolean(override),
      };
    });

    return {
      branch,
      categories,
      items,
    };
  }

  /** Upserts a branch-specific availability, out-of-stock, or price override for a product. */
  async upsertBranchProduct(
    branchId: string,
    productId: string,
    dto: UpdateBranchProductDto,
    actor: AuthenticatedUser,
  ) {
    assertBranchAccess(actor, branchId);

    const [branch, product] = await Promise.all([
      this.prisma.branch.findUnique({ where: { id: branchId }, select: { id: true } }),
      this.prisma.product.findUnique({
        where: { id: productId },
        select: { id: true, basePriceCents: true },
      }),
    ]);

    if (!branch) {
      throw new NotFoundException('Branch not found');
    }
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const updateData: Prisma.BranchProductUpdateInput = {};
    if (dto.isAvailable !== undefined) {
      updateData.isAvailable = dto.isAvailable;
    }
    if (dto.outOfStock !== undefined) {
      updateData.outOfStock = dto.outOfStock;
    }
    if (dto.priceCentsOverride !== undefined) {
      updateData.priceCentsOverride = dto.priceCentsOverride;
    }

    const saved = await this.prisma.branchProduct.upsert({
      where: {
        branchId_productId: { branchId, productId },
      },
      update: updateData,
      create: {
        branchId,
        productId,
        isAvailable: dto.isAvailable ?? true,
        outOfStock: dto.outOfStock ?? false,
        priceCentsOverride: dto.priceCentsOverride ?? null,
      },
    });

    void this.activityLogsService?.record({
      userId: actor.id,
      action: 'BRANCH_PRODUCT_UPDATED',
      targetType: 'BranchProduct',
      targetId: `${branchId}:${productId}`,
      summary: `Updated branch menu override for product ${productId} in branch ${branchId}`,
      metadata: {
        branchId,
        productId,
        isAvailable: saved.isAvailable,
        outOfStock: saved.outOfStock,
        priceCentsOverride: saved.priceCentsOverride,
      },
    });

    return {
      ...saved,
      effectivePriceCents: saved.priceCentsOverride ?? product.basePriceCents,
    };
  }
}
