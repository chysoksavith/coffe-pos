import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import argon2 from 'argon2';
import { ActivityLogsService } from '../activity-logs/activity-logs.service.js';
import {
  mapPermissions,
  type AuthenticatedUser,
} from '../../common/types/auth.types.js';
import {
  assertAnyBranchAccess,
  assertBranchAccess,
  canManageAllBranches,
  getAssignedBranchIds,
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

const ROLE_WITH_PERMISSIONS_SELECT = {
  id: true,
  name: true,
  permissions: {
    select: { permission: { select: { key: true } } },
  },
} as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly activityLogsService?: ActivityLogsService,
  ) {}

  /** Returns a paginated list of users scoped to the actor's accessible branches (all for super-admin). */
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

  /** Returns a single user profile scoped to the actor's branches (uniform 404 when out-of-scope). */
  async getUserById(id: string, actor: AuthenticatedUser) {
    const allowAll = canManageAllBranches(actor);
    const user = allowAll
      ? await this.prisma.user.findUnique({
          where: { id },
          select: USER_PUBLIC_SELECT,
        })
      : await this.prisma.user.findFirst({
          where: {
            id,
            branches: { some: { branchId: { in: getAssignedBranchIds(actor) } } },
          },
          select: USER_PUBLIC_SELECT,
        });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  /** Creates a new staff user scoped to the actor's authorized branch(es) without role escalation. */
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
        select: ROLE_WITH_PERMISSIONS_SELECT,
      });
      if (!role) {
        throw new NotFoundException('Role not found');
      }
      this.assertCanAssignRole(actor, role);
    } else {
      const defaultRole = await this.prisma.role.findFirst({
        where: { isDefault: true },
        select: ROLE_WITH_PERMISSIONS_SELECT,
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

    const created = await this.prisma.user.create({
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

    void this.activityLogsService?.record({
      userId: actor.id,
      action: 'USER_CREATED',
      targetType: 'User',
      targetId: created.id,
      summary: `Created user ${created.email} (${created.role.name})`,
      metadata: { roleId, roleName: created.role.name, branchIds },
    });

    return created;
  }

  /** Updates a user's profile fields after verifying branch access and role hierarchy. */
  async updateUser(id: string, dto: UpdateUserDto, actor: AuthenticatedUser) {
    await this.assertCanManageTargetUser(id, actor);

    const updated = await this.prisma.user.update({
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

    void this.activityLogsService?.record({
      userId: actor.id,
      action: 'USER_UPDATED',
      targetType: 'User',
      targetId: updated.id,
      summary: `Updated user profile ${updated.email}`,
    });

    return updated;
  }

  /** Atomically updates a user's role while preventing privilege escalation and last-admin demotion. */
  async updateUserRole(
    targetUserId: string,
    dto: UpdateUserRoleDto,
    actor: AuthenticatedUser,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const [targetUser, targetRole] = await Promise.all([
        tx.user.findUnique({
          where: { id: targetUserId },
          select: {
            id: true,
            role: { select: ROLE_WITH_PERMISSIONS_SELECT },
            branches: { select: { branchId: true } },
          },
        }),
        tx.role.findUnique({
          where: { id: dto.roleId },
          select: ROLE_WITH_PERMISSIONS_SELECT,
        }),
      ]);

      if (!targetUser) {
        throw new NotFoundException('User not found');
      }
      assertAnyBranchAccess(
        actor,
        targetUser.branches.map((b) => b.branchId),
      );
      this.assertCanModifyUserRole(actor, targetUser.role);

      if (!targetRole) {
        throw new NotFoundException('Role not found');
      }
      this.assertCanAssignRole(actor, targetRole);

      if (
        targetUserId === actor.id &&
        (targetUser.role.name === 'admin' ||
          targetUser.role.name === 'super-admin') &&
        targetRole.name !== targetUser.role.name
      ) {
        const activeAdmins = await tx.user.count({
          where: { isActive: true, role: { name: targetUser.role.name } },
        });
        if (activeAdmins <= 1) {
          throw new BadRequestException(
            `Cannot demote the last active ${targetUser.role.name}`,
          );
        }
      }

      const updated = await tx.user.update({
        where: { id: targetUserId },
        data: { roleId: targetRole.id },
        select: USER_PUBLIC_SELECT,
      });

      void this.activityLogsService?.record({
        userId: actor.id,
        action: 'USER_ROLE_CHANGED',
        targetType: 'User',
        targetId: updated.id,
        summary: `Changed role for ${updated.email} from ${targetUser.role.name} to ${targetRole.name}`,
        metadata: { fromRole: targetUser.role.name, toRole: targetRole.name },
      });

      return updated;
    });
  }

  /** Enables or disables a user account while enforcing branch access and role hierarchy. */
  async updateUserStatus(
    targetUserId: string,
    dto: UpdateUserStatusDto,
    actor: AuthenticatedUser,
  ) {
    if (targetUserId === actor.id && !dto.isActive) {
      throw new BadRequestException('Cannot disable your own account');
    }

    await this.assertCanManageTargetUser(targetUserId, actor);

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: {
        isActive: dto.isActive,
        ...(!dto.isActive ? { tokenVersion: { increment: 1 } } : {}),
      },
      select: USER_PUBLIC_SELECT,
    });

    void this.activityLogsService?.record({
      userId: actor.id,
      action: 'USER_STATUS_TOGGLED',
      targetType: 'User',
      targetId: updated.id,
      summary: `${dto.isActive ? 'Enabled' : 'Disabled'} user ${updated.email}`,
      metadata: { isActive: dto.isActive },
    });

    return updated;
  }

  /** Resets a staff member's password and revokes all of their active JWT sessions. */
  async resetUserPassword(
    targetUserId: string,
    dto: ResetUserPasswordDto,
    actor: AuthenticatedUser,
  ) {
    await this.assertCanManageTargetUser(targetUserId, actor);

    const passwordHash = await argon2.hash(dto.newPassword);
    await this.prisma.user.update({
      where: { id: targetUserId },
      data: {
        passwordHash,
        tokenVersion: { increment: 1 },
      },
    });

    void this.activityLogsService?.record({
      userId: actor.id,
      action: 'USER_PASSWORD_RESET',
      targetType: 'User',
      targetId: targetUserId,
      summary: `Reset password for user ${targetUserId}`,
    });

    return { id: targetUserId };
  }

  /** Deletes a staff user account while blocking self-delete, super-admin deletion, and escalation. */
  async deleteUser(targetUserId: string, actor: AuthenticatedUser) {
    if (targetUserId === actor.id) {
      throw new BadRequestException('Cannot delete your own account');
    }

    const target = await this.assertCanManageTargetUser(targetUserId, actor);

    if (target.role.name === 'super-admin') {
      throw new BadRequestException('Super-admin accounts cannot be deleted');
    }

    await this.prisma.user.delete({ where: { id: targetUserId } });

    void this.activityLogsService?.record({
      userId: actor.id,
      action: 'USER_DELETED',
      targetType: 'User',
      targetId: targetUserId,
      summary: `Deleted user ${targetUserId}`,
    });

    return { id: targetUserId };
  }

  /** Replaces a user's branch assignments within the actor's authorized branch scope. */
  async assignUserBranches(
    targetUserId: string,
    dto: AssignUserBranchesDto,
    actor: AuthenticatedUser,
  ) {
    await this.assertCanManageTargetUser(targetUserId, actor);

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

    const allowAll = canManageAllBranches(actor);
    const actorBranchIds = getAssignedBranchIds(actor);

    return this.prisma.$transaction(async (tx) => {
      if (allowAll) {
        await tx.userBranch.deleteMany({ where: { userId: targetUserId } });
      } else {
        await tx.userBranch.deleteMany({
          where: {
            userId: targetUserId,
            branchId: { in: actorBranchIds },
          },
        });
      }

      const preservedDefault = allowAll
        ? null
        : await tx.userBranch.findFirst({
            where: { userId: targetUserId, isDefault: true },
            select: { branchId: true },
          });

      const resolvedDefaultId = preservedDefault
        ? null
        : dto.defaultBranchId && branchIds.includes(dto.defaultBranchId)
          ? dto.defaultBranchId
          : (branchIds[0] ?? null);

      if (branchIds.length > 0) {
        await tx.userBranch.createMany({
          data: branchIds.map((branchId) => ({
            userId: targetUserId,
            branchId,
            isDefault: branchId === resolvedDefaultId,
          })),
        });
      }

      const updated = await tx.user.findUniqueOrThrow({
        where: { id: targetUserId },
        select: USER_PUBLIC_SELECT,
      });

      void this.activityLogsService?.record({
        userId: actor.id,
        action: 'USER_BRANCHES_UPDATED',
        targetType: 'User',
        targetId: updated.id,
        summary: `Updated branch assignments for ${updated.email}`,
        metadata: { branchIds },
      });

      return updated;
    });
  }

  /** Ensures the target user exists, shares branch scope, and is not above the actor's privilege level. */
  private async assertCanManageTargetUser(
    targetUserId: string,
    actor: AuthenticatedUser,
  ) {
    const existing = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        role: { select: ROLE_WITH_PERMISSIONS_SELECT },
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
    this.assertCanModifyUserRole(actor, existing.role);

    return existing;
  }

  /** Prevents non-super-admins from modifying super-admin accounts or users with higher permissions. */
  private assertCanModifyUserRole(
    actor: AuthenticatedUser,
    targetRole: {
      name: string;
      permissions?: ReadonlyArray<{ permission: { key: string } }>;
    },
  ) {
    if (actor.role.name === 'super-admin') {
      return;
    }
    if (targetRole.name === 'super-admin') {
      throw new ForbiddenException(
        'Only super-admin can manage super-admin accounts',
      );
    }

    const targetPerms = mapPermissions(targetRole.permissions ?? []);
    const actorPerms = new Set(actor.permissions);
    if (targetPerms.some((key) => !actorPerms.has(key))) {
      throw new ForbiddenException(
        'Cannot manage a user with permissions you do not hold',
      );
    }
  }

  /** Prevents non-super-admins from assigning super-admin or roles with permissions they lack. */
  private assertCanAssignRole(
    actor: AuthenticatedUser,
    targetRole: {
      name: string;
      permissions?: ReadonlyArray<{ permission: { key: string } }>;
    },
  ) {
    if (actor.role.name === 'super-admin') {
      return;
    }
    if (targetRole.name === 'super-admin') {
      throw new ForbiddenException(
        'Only super-admin can assign the super-admin role',
      );
    }

    const targetPerms = mapPermissions(targetRole.permissions ?? []);
    const actorPerms = new Set(actor.permissions);
    if (targetPerms.some((key) => !actorPerms.has(key))) {
      throw new ForbiddenException(
        'Cannot assign a role containing permissions you do not hold',
      );
    }
  }
}
