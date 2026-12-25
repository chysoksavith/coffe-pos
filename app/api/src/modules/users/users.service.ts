import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import argon2 from 'argon2';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import {
  assertAnyBranchAccess,
  assertBranchAccess,
  canManageAllBranches,
  resolveBranchScope,
  resolveWriteBranchId,
} from '../../common/utils/branch-access.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AssignUserBranchesDto } from './dto/assign-user-branches.dto.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { ListUsersQueryDto } from './dto/list-users-query.dto.js';
import { ResetUserPasswordDto } from './dto/reset-user-password.dto.js';
import { UpdateUserRoleDto } from './dto/update-user-role.dto.js';
import { UpdateUserStatusDto } from './dto/update-user-status.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';

const USER_PUBLIC_SELECT = {
  id: true,
  email: true,
  name: true,
  phone: true,
  isActive: true,
  avatarUrl: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  role: {
    select: {
      id: true,
      name: true,
      label: true,
    },
  },
  branches: {
    orderBy: { isDefault: 'desc' },
    select: {
      isDefault: true,
      branch: {
        select: {
          id: true,
          code: true,
          name: true,
          isActive: true,
        },
      },
    },
  },
} as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Returns a paginated list of users scoped to the actor's accessible branches. */
  async listUsers(query: ListUsersQueryDto, actor: AuthenticatedUser) {
    const search = query.search?.trim();
    const branchScope = resolveBranchScope(actor, query.branchId);

    const where: Prisma.UserWhereInput = {
      ...(branchScope !== undefined
        ? { branches: { some: { branchId: branchScope } } }
        : {}),
      ...(search
        ? {
            OR: [
              { email: { contains: search, mode: 'insensitive' } },
              { name: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(query.roleId ? { roleId: query.roleId } : {}),
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        select: USER_PUBLIC_SELECT,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  /** Returns a single user profile after verifying the actor's branch access. */
  async getUserById(id: string, actor: AuthenticatedUser) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: USER_PUBLIC_SELECT,
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    assertAnyBranchAccess(
      actor,
      user.branches.map((ub) => ub.branch.id),
    );

    return user;
  }

  /** Creates a new staff user scoped to the actor's authorized branch(es). */
  async createUser(dto: CreateUserDto, actor: AuthenticatedUser) {
    const email = dto.email.trim().toLowerCase();

    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    let roleId = dto.roleId;
    if (roleId) {
      const role = await this.prisma.role.findUnique({
        where: { id: roleId },
        select: { id: true },
      });
      if (!role) {
        throw new NotFoundException('Role not found');
      }
    } else {
      const defaultRole = await this.prisma.role.findFirst({
        where: { isDefault: true },
        select: { id: true },
      });
      if (!defaultRole) {
        throw new InternalServerErrorException('Default role is not configured');
      }
      roleId = defaultRole.id;
    }

    let branchIds = [...new Set(dto.branchIds ?? [])];
    if (branchIds.length > 0) {
      for (const branchId of branchIds) {
        assertBranchAccess(actor, branchId);
      }
      const found = await this.prisma.branch.findMany({
        where: { id: { in: branchIds } },
        select: { id: true },
      });
      if (found.length !== branchIds.length) {
        throw new BadRequestException('One or more branchIds are invalid');
      }
    } else if (!canManageAllBranches(actor)) {
      branchIds = [resolveWriteBranchId(actor)];
    }

    const resolvedDefaultId =
      dto.defaultBranchId && branchIds.includes(dto.defaultBranchId)
        ? dto.defaultBranchId
        : (branchIds[0] ?? null);

    const passwordHash = await argon2.hash(dto.password);

    return this.prisma.user.create({
      data: {
        email,
        name: dto.name.trim(),
        phone: dto.phone?.trim() || null,
        passwordHash,
        roleId,
        isActive: dto.isActive ?? true,
        ...(branchIds.length > 0
          ? {
              branches: {
                create: branchIds.map((branchId) => ({
                  branchId,
                  isDefault: branchId === resolvedDefaultId,
                })),
              },
            }
          : {}),
      },
      select: USER_PUBLIC_SELECT,
    });
  }

  /** Updates a user's profile fields after verifying the actor's branch access. */
  async updateUser(id: string, dto: UpdateUserDto, actor: AuthenticatedUser) {
    await this.assertTargetUserInActorBranch(id, actor);

    return this.prisma.user.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() || null } : {}),
        ...(dto.avatarUrl !== undefined
          ? { avatarUrl: dto.avatarUrl.trim() || null }
          : {}),
      },
      select: USER_PUBLIC_SELECT,
    });
  }

  /** Updates a user's role while enforcing branch isolation and admin safeguards. */
  async updateUserRole(
    targetUserId: string,
    dto: UpdateUserRoleDto,
    actor: AuthenticatedUser,
  ) {
    const [targetUser, targetRole] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: targetUserId },
        select: {
          id: true,
          role: { select: { name: true } },
          branches: { select: { branchId: true } },
        },
      }),
      this.prisma.role.findUnique({
        where: { id: dto.roleId },
        select: { id: true, name: true },
      }),
    ]);

    if (!targetUser) {
      throw new NotFoundException('User not found');
    }
    assertAnyBranchAccess(
      actor,
      targetUser.branches.map((b) => b.branchId),
    );
    if (!targetRole) {
      throw new NotFoundException('Role not found');
    }

    if (
      targetUserId === actor.id &&
      (targetUser.role.name === 'admin' ||
        targetUser.role.name === 'super-admin') &&
      targetRole.name !== targetUser.role.name
    ) {
      const activeAdmins = await this.prisma.user.count({
        where: { isActive: true, role: { name: targetUser.role.name } },
      });
      if (activeAdmins <= 1) {
        throw new BadRequestException(
          `Cannot demote the last active ${targetUser.role.name}`,
        );
      }
    }

    return this.prisma.user.update({
      where: { id: targetUserId },
      data: { roleId: targetRole.id },
      select: USER_PUBLIC_SELECT,
    });
  }

  /** Enables or disables a user account while enforcing branch access and blocking self-disable. */
  async updateUserStatus(
    targetUserId: string,
    dto: UpdateUserStatusDto,
    actor: AuthenticatedUser,
  ) {
    if (targetUserId === actor.id && !dto.isActive) {
      throw new BadRequestException('Cannot disable your own account');
    }

    await this.assertTargetUserInActorBranch(targetUserId, actor);

    return this.prisma.user.update({
      where: { id: targetUserId },
      data: { isActive: dto.isActive },
      select: USER_PUBLIC_SELECT,
    });
  }

  /** Resets a staff member's password after verifying the actor's branch access. */
  async resetUserPassword(
    targetUserId: string,
    dto: ResetUserPasswordDto,
    actor: AuthenticatedUser,
  ) {
    await this.assertTargetUserInActorBranch(targetUserId, actor);

    const passwordHash = await argon2.hash(dto.newPassword);
    await this.prisma.user.update({
      where: { id: targetUserId },
      data: { passwordHash },
    });

    return { id: targetUserId };
  }

  /** Deletes a staff user account while blocking self-delete and super-admin deletion. */
  async deleteUser(targetUserId: string, actor: AuthenticatedUser) {
    if (targetUserId === actor.id) {
      throw new BadRequestException('Cannot delete your own account');
    }

    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        role: { select: { name: true } },
        branches: { select: { branchId: true } },
      },
    });
    if (!target) {
      throw new NotFoundException('User not found');
    }

    assertAnyBranchAccess(
      actor,
      target.branches.map((b) => b.branchId),
    );

    if (target.role.name === 'super-admin') {
      throw new BadRequestException('Super-admin accounts cannot be deleted');
    }

    await this.prisma.user.delete({ where: { id: targetUserId } });
    return { id: targetUserId };
  }

  /** Replaces a user's branch assignments while enforcing actor branch access. */
  async assignUserBranches(
    targetUserId: string,
    dto: AssignUserBranchesDto,
    actor: AuthenticatedUser,
  ) {
    await this.assertTargetUserInActorBranch(targetUserId, actor);

    const branchIds = [...new Set(dto.branchIds)];
    for (const branchId of branchIds) {
      assertBranchAccess(actor, branchId);
    }

    if (branchIds.length > 0) {
      const found = await this.prisma.branch.findMany({
        where: { id: { in: branchIds } },
        select: { id: true },
      });
      if (found.length !== branchIds.length) {
        throw new BadRequestException('One or more branchIds are invalid');
      }
    }

    const resolvedDefaultId =
      dto.defaultBranchId && branchIds.includes(dto.defaultBranchId)
        ? dto.defaultBranchId
        : (branchIds[0] ?? null);

    return this.prisma.$transaction(async (tx) => {
      await tx.userBranch.deleteMany({ where: { userId: targetUserId } });

      if (branchIds.length > 0) {
        await tx.userBranch.createMany({
          data: branchIds.map((branchId) => ({
            userId: targetUserId,
            branchId,
            isDefault: branchId === resolvedDefaultId,
          })),
        });
      }

      return tx.user.findUniqueOrThrow({
        where: { id: targetUserId },
        select: USER_PUBLIC_SELECT,
      });
    });
  }

  /** Ensures the target user exists and belongs to at least one of the actor's branches. */
  private async assertTargetUserInActorBranch(
    targetUserId: string,
    actor: AuthenticatedUser,
  ) {
    const existing = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        branches: { select: { branchId: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException('User not found');
    }

    assertAnyBranchAccess(
      actor,
      existing.branches.map((b) => b.branchId),
    );
  }
}
