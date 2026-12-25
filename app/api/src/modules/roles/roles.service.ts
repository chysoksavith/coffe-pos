import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateRoleDto } from './dto/create-role.dto.js';
import { UpdateRoleDto } from './dto/update-role.dto.js';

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
  constructor(private readonly prisma: PrismaService) {}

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

  /** Creates a new role and attaches the specified permissions. */
  async createRole(dto: CreateRoleDto) {
    const name = dto.name.trim().toLowerCase();

    const existing = await this.prisma.role.findUnique({
      where: { name },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`Role "${name}" already exists`);
    }

    const permissionIds = [...new Set(dto.permissionIds ?? [])];
    await this.assertPermissionsExist(permissionIds);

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

    return this.formatRole(role);
  }

  /** Updates a role's metadata, default flag, and permission assignments. */
  async updateRole(id: string, dto: UpdateRoleDto) {
    const existing = await this.prisma.role.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Role not found');
    }

    const permissionIds =
      dto.permissionIds !== undefined
        ? [...new Set(dto.permissionIds)]
        : undefined;
    if (permissionIds !== undefined) {
      await this.assertPermissionsExist(permissionIds);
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

    return this.formatRole(role);
  }

  /** Deletes a non-system role that has no assigned users. */
  async deleteRole(id: string) {
    const role = await this.prisma.role.findUnique({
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

    await this.prisma.role.delete({ where: { id } });
    return { id };
  }

  /** Ensures every provided permission ID exists in the database. */
  private async assertPermissionsExist(permissionIds: string[]) {
    if (permissionIds.length === 0) {
      return;
    }

    const found = await this.prisma.permission.findMany({
      where: { id: { in: permissionIds } },
      select: { id: true },
    });

    if (found.length !== permissionIds.length) {
      throw new BadRequestException('One or more permissionIds are invalid');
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
