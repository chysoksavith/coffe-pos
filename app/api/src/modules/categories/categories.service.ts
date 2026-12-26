import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ActivityLogsService } from '../activity-logs/activity-logs.service.js';
import type { CreateCategoryDto } from './dto/create-category.dto.js';
import type { ListCategoriesQueryDto } from './dto/list-categories-query.dto.js';
import type { UpdateCategoryDto } from './dto/update-category.dto.js';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly activityLogsService?: ActivityLogsService,
  ) {}

  /** Lists categories ordered by sortOrder and name with product counts. */
  async listCategories(query: ListCategoriesQueryDto) {
    const where: Prisma.CategoryWhereInput = {};

    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { nameEn: { contains: term, mode: 'insensitive' } },
        { nameKm: { contains: term, mode: 'insensitive' } },
      ];
    }

    return this.prisma.category.findMany({
      where,
      orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
      include: {
        _count: { select: { products: true } },
      },
    });
  }

  /** Fetches a single category by ID or throws 404. */
  async getCategoryById(id: string) {
    const category = await this.prisma.category.findUnique({
      where: { id },
      include: {
        _count: { select: { products: true } },
      },
    });
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    return category;
  }

  /** Creates a new menu category. */
  async createCategory(dto: CreateCategoryDto) {
    const nameEn = dto.nameEn.trim();
    if (!nameEn) {
      throw new BadRequestException('Category English name is required');
    }

    const created = await this.prisma.category.create({
      data: {
        nameEn,
        nameKm: dto.nameKm?.trim() || null,
        icon: dto.icon?.trim() || null,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
      },
      include: {
        _count: { select: { products: true } },
      },
    });

    void this.activityLogsService?.record({
      action: 'CATEGORY_CREATED',
      targetType: 'Category',
      targetId: created.id,
      summary: `Created category ${created.nameEn}`,
    });

    return created;
  }

  /** Updates an existing menu category. */
  async updateCategory(id: string, dto: UpdateCategoryDto) {
    await this.getCategoryById(id);

    const data: Prisma.CategoryUpdateInput = {};
    if (dto.nameEn !== undefined) {
      const nameEn = dto.nameEn.trim();
      if (!nameEn) {
        throw new BadRequestException('Category English name cannot be empty');
      }
      data.nameEn = nameEn;
    }
    if (dto.nameKm !== undefined) {
      data.nameKm = dto.nameKm ? dto.nameKm.trim() : null;
    }
    if (dto.icon !== undefined) {
      data.icon = dto.icon ? dto.icon.trim() : null;
    }
    if (dto.sortOrder !== undefined) {
      data.sortOrder = dto.sortOrder;
    }
    if (dto.isActive !== undefined) {
      data.isActive = dto.isActive;
    }

    const updated = await this.prisma.category.update({
      where: { id },
      data,
      include: {
        _count: { select: { products: true } },
      },
    });

    void this.activityLogsService?.record({
      action: 'CATEGORY_UPDATED',
      targetType: 'Category',
      targetId: updated.id,
      summary: `Updated category ${updated.nameEn}`,
    });

    return updated;
  }

  /** Atomically deletes a category when no products are linked to it. */
  async deleteCategory(id: string) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.category.findUnique({
        where: { id },
        include: {
          _count: { select: { products: true } },
        },
      });
      if (!existing) {
        throw new NotFoundException('Category not found');
      }
      if (existing._count.products > 0) {
        throw new BadRequestException(
          'Cannot delete a category that still has products',
        );
      }

      await tx.category.delete({ where: { id } });

      void this.activityLogsService?.record({
        action: 'CATEGORY_DELETED',
        targetType: 'Category',
        targetId: id,
        summary: `Deleted category ${existing.nameEn}`,
      });

      return { id };
    });
  }
}
