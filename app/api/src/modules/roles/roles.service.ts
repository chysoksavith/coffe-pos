import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ActivityLogsService } from '../activity-logs/activity-logs.service.js';
import { CreateRoleDto } from './dto/create-role.dto.js';
import { UpdateRoleDto } from './dto/update-role.dto.js';

const PRIVILEGED_ROLE_NAMES = new Set(['super-admin', 'admin']);

const ROLE_SELECT = {
  id: true,
  name: true,
  label: true,
  description: true,
  isSystem: true,
  isDefault: true,
  createdAt: true,
  updatedAt: true,
  _count: {
    select: { users: true },
  },
  permissions: {
    select: {
      permission: {
        select: {
          id: true,
          key: true,
          group: true,
          description: true,
        },
      },
    },
  },
} as const;

type RoleRecord = Prisma.RoleGetPayload<{ select: typeof ROLE_SELECT }>;

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly activityLogsService?: ActivityLogsService,
  ) {}

  /** Returns all permissions grouped by their resource group. */
  async listPermissionsGrouped() {
    const permissions = await this.prisma.permission.findMany({
      orderBy: [{ group: 'asc' }, { key: 'asc' }],
      select: {
        id: true,
        key: true,
        group: true,
        description: true,
      },
    });

    const grouped = new Map<string, typeof permissions>();
    for (const perm of permissions) {
      const list = grouped.get(perm.group) ?? [];
      list.push(perm);
      grouped.set(perm.group, list);
    }

    return Array.from(grouped.entries()).map(([group, items]) => ({
      group,
      permissions: items,
    }));
  }

  /** Returns all roles with assigned permissions and user counts. */
  async listRoles() {
    const roles = await this.prisma.role.findMany({
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
      select: ROLE_SELECT,
    });

    return roles.map((role) => this.formatRole(role));
  }

  /** Returns a single role with its assigned permissions and user count. */
  async getRoleById(id: string) {
    const role = await this.prisma.role.findUnique({
      where: { id },
      select: ROLE_SELECT,
    });
    if (!role) {
      throw new NotFoundException('Role not found');
    }

    return this.formatRole(role);
  }

  /** Creates a new role while blocking privilege escalation and privileged default roles. */
  async createRole(dto: CreateRoleDto, actor: AuthenticatedUser) {
    const name = dto.name.trim().toLowerCase();

    const existing = await this.prisma.role.findUnique({
      where: { name },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`Role "${name}" already exists`);
    }

    const permissionIds = [...new Set(dto.permissionIds ?? [])];
    const permKeys = await this.validateAssignablePermissions(
      permissionIds,
      actor,
    );

    if (dto.isDefault) {
      this.assertSafeDefaultRole(name, permKeys);
    }

    const role = await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.role.updateMany({
          where: { isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.role.create({
        data: {
          name,
          label: dto.label.trim(),
          description: dto.description?.trim() || null,
          isDefault: dto.isDefault ?? false,
          permissions: {
            create: permissionIds.map((permissionId) => ({ permissionId })),
          },
        },
        select: ROLE_SELECT,
      });
    });

    const formatted = this.formatRole(role);
    void this.activityLogsService?.record({
      userId: actor.id,
      action: 'ROLE_CREATED',
      targetType: 'Role',
      targetId: role.id,
      summary: `Created role ${role.name}`,
      metadata: { permissionCount: permissionIds.length },
    });
    return formatted;
  }

  /** Updates a role while protecting super-admin and blocking permission escalation. */
  async updateRole(id: string, dto: UpdateRoleDto, actor: AuthenticatedUser) {
    const existing = await this.prisma.role.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        isSystem: true,
        permissions: {
          select: { permission: { select: { key: true } } },
        },
      },
    });
    if (!existing) {
      throw new NotFoundException('Role not found');
    }

    if (existing.name === 'super-admin') {
      if (actor.role.name !== 'super-admin') {
        throw new ForbiddenException(
          'Only super-admin can modify the super-admin role',
        );
      }
      if (dto.permissionIds !== undefined) {
        throw new BadRequestException(
          'Super-admin role permissions cannot be modified',
        );
      }
    }

    const permissionIds =
      dto.permissionIds !== undefined
        ? [...new Set(dto.permissionIds)]
        : undefined;
    let effectivePermKeys = existing.permissions.map((p) => p.permission.key);
    if (permissionIds !== undefined) {
      effectivePermKeys = await this.validateAssignablePermissions(
        permissionIds,
        actor,
      );
    }

    if (dto.isDefault) {
      this.assertSafeDefaultRole(existing.name, effectivePermKeys);
    }

    const role = await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.role.updateMany({
          where: { isDefault: true, NOT: { id } },
          data: { isDefault: false },
        });
      }

      if (permissionIds !== undefined) {
        await tx.rolePermission.deleteMany({ where: { roleId: id } });
      }

      return tx.role.update({
        where: { id },
        data: {
          ...(dto.label !== undefined ? { label: dto.label.trim() } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description.trim() || null }
            : {}),
          ...(dto.isDefault !== undefined ? { isDefault: dto.isDefault } : {}),
          ...(permissionIds !== undefined
            ? {
                permissions: {
                  create: permissionIds.map((permissionId) => ({
                    permissionId,
                  })),
                },
              }
            : {}),
        },
        select: ROLE_SELECT,
      });
    });

    const formatted = this.formatRole(role);
    void this.activityLogsService?.record({
      userId: actor.id,
      action: 'ROLE_UPDATED',
      targetType: 'Role',
      targetId: role.id,
      summary: `Updated role ${role.name}`,
      metadata:
        permissionIds !== undefined
          ? { permissionCount: permissionIds.length }
          : undefined,
    });
    return formatted;
  }

  /** Atomically deletes a non-system role that has no assigned users. */
  async deleteRole(id: string) {
    return this.prisma.$transaction(async (tx) => {
      const role = await tx.role.findUnique({
        where: { id },
        select: {
          id: true,
          isSystem: true,
          _count: { select: { users: true } },
        },
      });
      if (!role) {
        throw new NotFoundException('Role not found');
      }
      if (role.isSystem) {
        throw new BadRequestException('System roles cannot be deleted');
      }
      if (role._count.users > 0) {
        throw new ConflictException('Cannot delete a role assigned to users');
      }

      await tx.role.delete({ where: { id } });
      void this.activityLogsService?.record({
        action: 'ROLE_DELETED',
        targetType: 'Role',
        targetId: id,
        summary: `Deleted role ${id}`,
      });
      return { id };
    });
  }

  /** Verifies permission IDs exist and are assignable by the actor without escalation. */
  private async validateAssignablePermissions(
    permissionIds: string[],
    actor: AuthenticatedUser,
  ): Promise<string[]> {
    if (permissionIds.length === 0) {
      return [];
    }

    const found = await this.prisma.permission.findMany({
      where: { id: { in: permissionIds } },
      select: { id: true, key: true },
    });

    if (found.length !== permissionIds.length) {
      throw new BadRequestException('One or more permissionIds are invalid');
    }

    const keys = found.map((p) => p.key);
    if (actor.role.name !== 'super-admin') {
      const actorPerms = new Set(actor.permissions);
      const unauthorized = keys.filter((key) => !actorPerms.has(key));
      if (unauthorized.length > 0) {
        throw new ForbiddenException(
          'Cannot assign permissions that your account does not hold',
        );
      }
    }

    return keys;
  }

  /** Prevents privileged roles or management permissions from becoming the default role. */
  private assertSafeDefaultRole(roleName: string, permissionKeys: string[]) {
    if (PRIVILEGED_ROLE_NAMES.has(roleName)) {
      throw new BadRequestException(
        `Role "${roleName}" cannot be set as the default role`,
      );
    }

    const hasManagementPerm = permissionKeys.some(
      (key) => key.endsWith(':manage') || key === 'branch:manage_all',
    );
    if (hasManagementPerm) {
      throw new BadRequestException(
        'Default role cannot include management permissions',
      );
    }
  }

  /** Flattens nested RolePermission rows into a clean role response object. */
  private formatRole(role: RoleRecord) {
    return {
      id: role.id,
      name: role.name,
      label: role.label,
      description: role.description,
      isSystem: role.isSystem,
      isDefault: role.isDefault,
      createdAt: role.createdAt,
      updatedAt: role.updatedAt,
      _count: role._count,
      permissions: role.permissions.map((rp) => rp.permission),
    };
  }
}
