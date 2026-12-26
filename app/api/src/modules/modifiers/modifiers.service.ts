import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ActivityLogsService } from '../activity-logs/activity-logs.service.js';
import type {
  CreateModifierGroupDto,
  ModifierOptionInputDto,
} from './dto/create-modifier-group.dto.js';
import type { ListModifiersQueryDto } from './dto/list-modifiers-query.dto.js';
import type { UpdateModifierGroupDto } from './dto/update-modifier-group.dto.js';

const MODIFIER_GROUP_INCLUDE = {
  options: {
    orderBy: [{ sortOrder: 'asc' as const }, { nameEn: 'asc' as const }],
  },
  _count: {
    select: { products: true },
  },
};

@Injectable()
export class ModifiersService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly activityLogsService?: ActivityLogsService,
  ) {}

  /** Lists modifier groups with their ordered options and linked product counts. */
  async listModifierGroups(query: ListModifiersQueryDto) {
    const where: Prisma.ModifierGroupWhereInput = {};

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

    return this.prisma.modifierGroup.findMany({
      where,
      orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
      include: MODIFIER_GROUP_INCLUDE,
    });
  }

  /** Fetches a single modifier group with its options or throws 404. */
  async getModifierGroupById(id: string) {
    const group = await this.prisma.modifierGroup.findUnique({
      where: { id },
      include: MODIFIER_GROUP_INCLUDE,
    });
    if (!group) {
      throw new NotFoundException('Modifier group not found');
    }
    return group;
  }

  /** Creates a modifier group along with its nested options inside a transaction. */
  async createModifierGroup(dto: CreateModifierGroupDto) {
    const nameEn = dto.nameEn.trim();
    if (!nameEn) {
      throw new BadRequestException('Modifier group English name is required');
    }

    const isRequired = dto.isRequired ?? false;
    const minSelect = dto.minSelect ?? (isRequired ? 1 : 0);
    const maxSelect = dto.maxSelect ?? Math.max(1, minSelect);
    this.validateSelectionBounds(isRequired, minSelect, maxSelect);

    const options = this.normalizeOptions(dto.options ?? []);

    const created = await this.prisma.modifierGroup.create({
      data: {
        nameEn,
        nameKm: dto.nameKm?.trim() || null,
        isRequired,
        minSelect,
        maxSelect,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
        options:
          options.length > 0
            ? { create: options.map(({ id: _id, ...opt }) => opt) }
            : undefined,
      },
      include: MODIFIER_GROUP_INCLUDE,
    });

    void this.activityLogsService?.record({
      action: 'MODIFIER_CREATED',
      targetType: 'ModifierGroup',
      targetId: created.id,
      summary: `Created modifier group ${created.nameEn}`,
    });

    return created;
  }

  /** Updates a modifier group and synchronizes its options inside a transaction. */
  async updateModifierGroup(id: string, dto: UpdateModifierGroupDto) {
    const existing = await this.getModifierGroupById(id);

    const isRequired = dto.isRequired ?? existing.isRequired;
    const minSelect = dto.minSelect ?? existing.minSelect;
    const maxSelect = dto.maxSelect ?? existing.maxSelect;
    this.validateSelectionBounds(isRequired, minSelect, maxSelect);

    const data: Prisma.ModifierGroupUpdateInput = {
      isRequired,
      minSelect,
      maxSelect,
    };

    if (dto.nameEn !== undefined) {
      const nameEn = dto.nameEn.trim();
      if (!nameEn) {
        throw new BadRequestException(
          'Modifier group English name cannot be empty',
        );
      }
      data.nameEn = nameEn;
    }
    if (dto.nameKm !== undefined) {
      data.nameKm = dto.nameKm ? dto.nameKm.trim() : null;
    }
    if (dto.sortOrder !== undefined) {
      data.sortOrder = dto.sortOrder;
    }
    if (dto.isActive !== undefined) {
      data.isActive = dto.isActive;
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.options !== undefined) {
        const normalized = this.normalizeOptions(dto.options);
        const existingIds = new Set(existing.options.map((opt) => opt.id));
        const keptIds = new Set<string>();

        for (const option of normalized) {
          const { id: optionId, ...optionFields } = option;
          if (optionId && existingIds.has(optionId)) {
            keptIds.add(optionId);
            await tx.modifierOption.update({
              where: { id: optionId },
              data: optionFields,
            });
          } else {
            await tx.modifierOption.create({
              data: { groupId: id, ...optionFields },
            });
          }
        }

        const removedIds = existing.options
          .map((opt) => opt.id)
          .filter((optionId) => !keptIds.has(optionId));
        if (removedIds.length > 0) {
          await tx.modifierOption.deleteMany({
            where: { groupId: id, id: { in: removedIds } },
          });
        }
      }

      const updated = await tx.modifierGroup.update({
        where: { id },
        data,
        include: MODIFIER_GROUP_INCLUDE,
      });

      void this.activityLogsService?.record({
        action: 'MODIFIER_UPDATED',
        targetType: 'ModifierGroup',
        targetId: updated.id,
        summary: `Updated modifier group ${updated.nameEn}`,
      });

      return updated;
    });
  }

  /** Deletes a modifier group and cascades its options and product links. */
  async deleteModifierGroup(id: string) {
    const existing = await this.getModifierGroupById(id);
    await this.prisma.modifierGroup.delete({ where: { id } });

    void this.activityLogsService?.record({
      action: 'MODIFIER_DELETED',
      targetType: 'ModifierGroup',
      targetId: id,
      summary: `Deleted modifier group ${existing.nameEn}`,
    });

    return { id };
  }

  /** Validates minSelect / maxSelect / isRequired consistency. */
  private validateSelectionBounds(
    isRequired: boolean,
    minSelect: number,
    maxSelect: number,
  ) {
    if (minSelect > maxSelect) {
      throw new BadRequestException(
        'Minimum selections cannot exceed maximum selections',
      );
    }
    if (isRequired && minSelect < 1) {
      throw new BadRequestException(
        'Required modifier groups must have minSelect of at least 1',
      );
    }
  }

  /** Cleans and orders modifier option inputs before persistence. */
  private normalizeOptions(options: ModifierOptionInputDto[]) {
    return options.map((opt, idx) => {
      const nameEn = opt.nameEn.trim();
      if (!nameEn) {
        throw new BadRequestException('Modifier option English name is required');
      }
      return {
        id: opt.id?.trim() || undefined,
        nameEn,
        nameKm: opt.nameKm?.trim() || null,
        priceDeltaCents: opt.priceDeltaCents ?? 0,
        sortOrder: opt.sortOrder ?? idx,
        isActive: opt.isActive ?? true,
      };
    });
  }
}
