import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ActivityLogsService } from '../activity-logs/activity-logs.service.js';
import type {
  CreateProductDto,
  ProductVariantInputDto,
} from './dto/create-product.dto.js';
import type { ListProductsQueryDto } from './dto/list-products-query.dto.js';
import type { UpdateProductDto } from './dto/update-product.dto.js';

const PRODUCT_DETAIL_INCLUDE = {
  category: {
    select: { id: true, nameEn: true, nameKm: true, icon: true },
  },
  variants: {
    orderBy: [{ sortOrder: 'asc' as const }, { nameEn: 'asc' as const }],
  },
  modifierGroups: {
    orderBy: { sortOrder: 'asc' as const },
    include: {
      group: {
        include: {
          options: {
            where: { isActive: true },
            orderBy: [{ sortOrder: 'asc' as const }, { nameEn: 'asc' as const }],
          },
        },
      },
    },
  },
};

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly activityLogsService?: ActivityLogsService,
  ) {}

  /** Lists paginated catalog products with category, variants, and modifier group links. */
  async listProducts(query: ListProductsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = query.skip ?? (page - 1) * limit;

    const where: Prisma.ProductWhereInput = {};
    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }
    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { sku: { contains: term, mode: 'insensitive' } },
        { nameEn: { contains: term, mode: 'insensitive' } },
        { nameKm: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ createdAt: 'desc' }],
        include: PRODUCT_DETAIL_INCLUDE,
      }),
      this.prisma.product.count({ where }),
    ]);

    return { items, total, page, limit };
  }

  /** Fetches a single product by ID with variants and attached modifier groups. */
  async getProductById(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: PRODUCT_DETAIL_INCLUDE,
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    return product;
  }

  /** Creates a catalog product along with its variants and modifier group assignments. */
  async createProduct(dto: CreateProductDto) {
    const sku = dto.sku.trim().toUpperCase();
    const nameEn = dto.nameEn.trim();
    if (!sku) {
      throw new BadRequestException('Product SKU is required');
    }
    if (!nameEn) {
      throw new BadRequestException('Product English name is required');
    }

    const [existingSku, category] = await Promise.all([
      this.prisma.product.findUnique({ where: { sku }, select: { id: true } }),
      this.prisma.category.findUnique({
        where: { id: dto.categoryId },
        select: { id: true },
      }),
    ]);

    if (existingSku) {
      throw new ConflictException(`Product SKU "${sku}" already exists`);
    }
    if (!category) {
      throw new NotFoundException('Selected category not found');
    }

    const variants = this.normalizeVariants(dto.variants ?? []);
    const modifierGroupIds = await this.validateModifierGroupIds(
      dto.modifierGroupIds ?? [],
    );

    const created = await this.prisma.product.create({
      data: {
        sku,
        nameEn,
        nameKm: dto.nameKm?.trim() || null,
        description: dto.description?.trim() || null,
        imageUrl: dto.imageUrl?.trim() || null,
        basePriceCents: dto.basePriceCents,
        categoryId: dto.categoryId,
        isActive: dto.isActive ?? true,
        variants:
          variants.length > 0
            ? {
                create: variants.map(({ id: _id, ...variant }) => variant),
              }
            : undefined,
        modifierGroups:
          modifierGroupIds.length > 0
            ? {
                create: modifierGroupIds.map((groupId, idx) => ({
                  groupId,
                  sortOrder: idx,
                })),
              }
            : undefined,
      },
      include: PRODUCT_DETAIL_INCLUDE,
    });

    void this.activityLogsService?.record({
      action: 'PRODUCT_CREATED',
      targetType: 'Product',
      targetId: created.id,
      summary: `Created product ${created.sku} (${created.nameEn})`,
      metadata: { sku: created.sku, basePriceCents: created.basePriceCents },
    });

    return created;
  }

  /** Updates a product and atomically replaces variants or modifier links when provided. */
  async updateProduct(id: string, dto: UpdateProductDto) {
    const existing = await this.getProductById(id);

    const data: Prisma.ProductUpdateInput = {};

    if (dto.sku !== undefined) {
      const sku = dto.sku.trim().toUpperCase();
      if (!sku) {
        throw new BadRequestException('Product SKU cannot be empty');
      }
      if (sku !== existing.sku) {
        const conflict = await this.prisma.product.findUnique({
          where: { sku },
          select: { id: true },
        });
        if (conflict) {
          throw new ConflictException(`Product SKU "${sku}" already exists`);
        }
      }
      data.sku = sku;
    }

    if (dto.nameEn !== undefined) {
      const nameEn = dto.nameEn.trim();
      if (!nameEn) {
        throw new BadRequestException('Product English name cannot be empty');
      }
      data.nameEn = nameEn;
    }
    if (dto.nameKm !== undefined) {
      data.nameKm = dto.nameKm ? dto.nameKm.trim() : null;
    }
    if (dto.description !== undefined) {
      data.description = dto.description ? dto.description.trim() : null;
    }
    if (dto.imageUrl !== undefined) {
      data.imageUrl = dto.imageUrl ? dto.imageUrl.trim() : null;
    }
    if (dto.basePriceCents !== undefined) {
      data.basePriceCents = dto.basePriceCents;
    }
    if (dto.isActive !== undefined) {
      data.isActive = dto.isActive;
    }
    if (dto.categoryId !== undefined && dto.categoryId !== existing.categoryId) {
      const category = await this.prisma.category.findUnique({
        where: { id: dto.categoryId },
        select: { id: true },
      });
      if (!category) {
        throw new NotFoundException('Selected category not found');
      }
      data.category = { connect: { id: dto.categoryId } };
    }

    const normalizedVariants =
      dto.variants !== undefined
        ? this.normalizeVariants(dto.variants)
        : undefined;
    const validGroupIds =
      dto.modifierGroupIds !== undefined
        ? await this.validateModifierGroupIds(dto.modifierGroupIds)
        : undefined;

    return this.prisma.$transaction(async (tx) => {
      if (normalizedVariants !== undefined) {
        const existingIds = new Set(existing.variants.map((v) => v.id));
        const keptIds = new Set<string>();

        for (const variant of normalizedVariants) {
          const { id: variantId, ...variantFields } = variant;
          if (variantId && existingIds.has(variantId)) {
            keptIds.add(variantId);
            await tx.productVariant.update({
              where: { id: variantId },
              data: variantFields,
            });
          } else {
            await tx.productVariant.create({
              data: { productId: id, ...variantFields },
            });
          }
        }

        const removedIds = existing.variants
          .map((v) => v.id)
          .filter((variantId) => !keptIds.has(variantId));
        if (removedIds.length > 0) {
          await tx.productVariant.deleteMany({
            where: { productId: id, id: { in: removedIds } },
          });
        }
      }

      if (validGroupIds !== undefined) {
        await tx.productModifierGroup.deleteMany({ where: { productId: id } });
        if (validGroupIds.length > 0) {
          await tx.productModifierGroup.createMany({
            data: validGroupIds.map((groupId, idx) => ({
              productId: id,
              groupId,
              sortOrder: idx,
            })),
          });
        }
      }

      const updated = await tx.product.update({
        where: { id },
        data,
        include: PRODUCT_DETAIL_INCLUDE,
      });

      void this.activityLogsService?.record({
        action: 'PRODUCT_UPDATED',
        targetType: 'Product',
        targetId: updated.id,
        summary: `Updated product ${updated.sku} (${updated.nameEn})`,
        metadata: { sku: updated.sku, basePriceCents: updated.basePriceCents, isActive: updated.isActive },
      });

      return updated;
    });
  }

  /** Deletes a product and cascades its variants, modifier links, and branch overrides. */
  async deleteProduct(id: string) {
    const existing = await this.getProductById(id);
    await this.prisma.product.delete({ where: { id } });

    void this.activityLogsService?.record({
      action: 'PRODUCT_DELETED',
      targetType: 'Product',
      targetId: id,
      summary: `Deleted product ${existing.sku} (${existing.nameEn})`,
    });

    return { id };
  }

  /** Normalizes product variants and ensures at most one default variant. */
  private normalizeVariants(variants: ProductVariantInputDto[]) {
    let defaultAssigned = false;
    const mapped = variants.map((variant, idx) => {
      const nameEn = variant.nameEn.trim();
      if (!nameEn) {
        throw new BadRequestException('Variant English name is required');
      }
      let isDefault = Boolean(variant.isDefault);
      if (isDefault && defaultAssigned) {
        isDefault = false;
      } else if (isDefault) {
        defaultAssigned = true;
      }

      return {
        id: variant.id?.trim() || undefined,
        nameEn,
        nameKm: variant.nameKm?.trim() || null,
        priceDeltaCents: variant.priceDeltaCents ?? 0,
        isDefault,
        sortOrder: variant.sortOrder ?? idx,
      };
    });

    if (mapped.length > 0 && !defaultAssigned && mapped[0]) {
      mapped[0].isDefault = true;
    }

    return mapped;
  }

  /** Deduplicates and verifies that all provided modifierGroupIds exist. */
  private async validateModifierGroupIds(groupIds: string[]) {
    const unique = Array.from(new Set(groupIds.filter(Boolean)));
    if (unique.length === 0) return [];

    const found = await this.prisma.modifierGroup.findMany({
      where: { id: { in: unique } },
      select: { id: true },
    });
    if (found.length !== unique.length) {
      throw new BadRequestException('One or more modifier groups do not exist');
    }
    return unique;
  }
}
