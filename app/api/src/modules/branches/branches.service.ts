import {
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ActivityLogsService } from '../activity-logs/activity-logs.service.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import {
  assertBranchAccess,
  canManageAllBranches,
  getAssignedBranchIds,
} from '../../common/utils/branch-access.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateBranchDto } from './dto/create-branch.dto.js';
import { ListBranchesQueryDto } from './dto/list-branches-query.dto.js';
import { UpdateBranchDto } from './dto/update-branch.dto.js';

const BRANCH_SELECT = {
  id: true,
  code: true,
  name: true,
  address: true,
  phone: true,
  lat: true,
  lng: true,
  timezone: true,
  currency: true,
  exchangeRateKhr: true,
  taxRateBps: true,
  receiptHeader: true,
  receiptFooter: true,
  primaryColor: true,
  fontSize: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  _count: {
    select: { users: true },
  },
} as const;

@Injectable()
export class BranchesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly activityLogsService?: ActivityLogsService,
  ) {}

  /** Lists paginated branches scoped to the user's assigned branches unless cross-branch admin. */
  async listBranches(query: ListBranchesQueryDto, actor: AuthenticatedUser) {
    const search = query.search?.trim();
    const allowAll = canManageAllBranches(actor);
    const assignedIds = getAssignedBranchIds(actor);

    const where: Prisma.BranchWhereInput = {
      ...(!allowAll ? { id: { in: assignedIds } } : {}),
      ...(search
        ? {
            OR: [
              { code: { contains: search, mode: 'insensitive' } },
              { name: { contains: search, mode: 'insensitive' } },
              { address: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.branch.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: [{ isActive: 'desc' }, { code: 'asc' }],
        select: BRANCH_SELECT,
      }),
      this.prisma.branch.count({ where }),
    ]);

    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  /** Returns active branches accessible to the current user for the POS branch switcher. */
  async listMyBranches(actor: AuthenticatedUser) {
    const allowAll = canManageAllBranches(actor);
    const assignedIds = getAssignedBranchIds(actor);

    const branches = await this.prisma.branch.findMany({
      where: {
        isActive: true,
        ...(!allowAll ? { id: { in: assignedIds } } : {}),
      },
      orderBy: { code: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        timezone: true,
        currency: true,
        exchangeRateKhr: true,
        taxRateBps: true,
        primaryColor: true,
        fontSize: true,
        isActive: true,
      },
    });

    const defaultBranchId =
      actor.branches.find((b) => b.isDefault)?.id ?? branches[0]?.id ?? null;

    return branches.map((branch) => ({
      ...branch,
      isDefault: branch.id === defaultBranchId,
    }));
  }

  /** Returns a single branch after verifying the user's branch access. */
  async getBranchById(id: string, actor: AuthenticatedUser) {
    assertBranchAccess(actor, id);

    const branch = await this.prisma.branch.findUnique({
      where: { id },
      select: BRANCH_SELECT,
    });
    if (!branch) {
      throw new NotFoundException('Branch not found');
    }

    return branch;
  }

  /** Creates a new branch with a normalized unique uppercase code. */
  async createBranch(dto: CreateBranchDto) {
    const code = dto.code.trim().toUpperCase();

    const existing = await this.prisma.branch.findUnique({
      where: { code },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`Branch code "${code}" already exists`);
    }

    const created = await this.prisma.branch.create({
      data: {
        code,
        name: dto.name.trim(),
        address: dto.address?.trim() || null,
        phone: dto.phone?.trim() || null,
        lat: dto.lat ?? null,
        lng: dto.lng ?? null,
        timezone: dto.timezone?.trim() || 'Asia/Phnom_Penh',
        currency: dto.currency ?? 'USD',
        exchangeRateKhr: dto.exchangeRateKhr ?? 4100,
        taxRateBps: dto.taxRateBps ?? 0,
        receiptHeader: dto.receiptHeader?.trim() || null,
        receiptFooter: dto.receiptFooter?.trim() || null,
        primaryColor: dto.primaryColor?.trim() || null,
        fontSize: dto.fontSize ?? 'md',
        isActive: dto.isActive ?? true,
      },
      select: BRANCH_SELECT,
    });

    void this.activityLogsService?.record({
      action: 'BRANCH_CREATED',
      targetType: 'Branch',
      targetId: created.id,
      summary: `Created branch ${created.code} (${created.name})`,
    });

    return created;
  }

  /** Updates branch settings after verifying access and code uniqueness. */
  async updateBranch(
    id: string,
    dto: UpdateBranchDto,
    actor: AuthenticatedUser,
  ) {
    assertBranchAccess(actor, id);

    const existing = await this.prisma.branch.findUnique({
      where: { id },
      select: { id: true, code: true },
    });
    if (!existing) {
      throw new NotFoundException('Branch not found');
    }

    let normalizedCode: string | undefined;
    if (dto.code !== undefined) {
      normalizedCode = dto.code.trim().toUpperCase();
      if (normalizedCode !== existing.code) {
        const duplicate = await this.prisma.branch.findUnique({
          where: { code: normalizedCode },
          select: { id: true },
        });
        if (duplicate) {
          throw new ConflictException(
            `Branch code "${normalizedCode}" already exists`,
          );
        }
      }
    }

    const updated = await this.prisma.branch.update({
      where: { id },
      data: {
        ...(normalizedCode !== undefined ? { code: normalizedCode } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.address !== undefined
          ? { address: dto.address.trim() || null }
          : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() || null } : {}),
        ...(dto.lat !== undefined ? { lat: dto.lat } : {}),
        ...(dto.lng !== undefined ? { lng: dto.lng } : {}),
        ...(dto.timezone !== undefined
          ? { timezone: dto.timezone.trim() || 'Asia/Phnom_Penh' }
          : {}),
        ...(dto.currency !== undefined ? { currency: dto.currency } : {}),
        ...(dto.exchangeRateKhr !== undefined
          ? { exchangeRateKhr: dto.exchangeRateKhr }
          : {}),
        ...(dto.taxRateBps !== undefined ? { taxRateBps: dto.taxRateBps } : {}),
        ...(dto.receiptHeader !== undefined
          ? { receiptHeader: dto.receiptHeader.trim() || null }
          : {}),
        ...(dto.receiptFooter !== undefined
          ? { receiptFooter: dto.receiptFooter.trim() || null }
          : {}),
        ...(dto.primaryColor !== undefined
          ? { primaryColor: dto.primaryColor?.trim() || null }
          : {}),
        ...(dto.fontSize !== undefined ? { fontSize: dto.fontSize } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      select: BRANCH_SELECT,
    });

    void this.activityLogsService?.record({
      userId: actor.id,
      action: 'BRANCH_UPDATED',
      targetType: 'Branch',
      targetId: updated.id,
      summary: `Updated branch ${updated.code} (${updated.name})`,
      metadata: {
        code: updated.code,
        currency: updated.currency,
        taxRateBps: updated.taxRateBps,
        exchangeRateKhr: updated.exchangeRateKhr,
        isActive: updated.isActive,
      },
    });

    return updated;
  }

  /** Atomically deletes a branch that has no assigned staff members. */
  async deleteBranch(id: string, actor: AuthenticatedUser) {
    assertBranchAccess(actor, id);

    return this.prisma.$transaction(async (tx) => {
      const branch = await tx.branch.findUnique({
        where: { id },
        select: {
          id: true,
          _count: { select: { users: true } },
        },
      });
      if (!branch) {
        throw new NotFoundException('Branch not found');
      }
      if (branch._count.users > 0) {
        throw new ConflictException(
          'Cannot delete a branch with assigned staff; deactivate it instead',
        );
      }

      await tx.branch.delete({ where: { id } });

      void this.activityLogsService?.record({
        userId: actor.id,
        action: 'BRANCH_DELETED',
        targetType: 'Branch',
        targetId: id,
        summary: `Deleted branch ${id}`,
      });

      return { id };
    });
  }
}
