import type { Request } from 'express';

export interface AuthRoleSummary {
  id: string;
  name: string;
  label: string;
}

export interface AuthBranchSummary {
  id: string;
  code: string;
  name: string;
  isDefault: boolean;
  isActive: boolean;
}

export interface ImpersonatorSummary {
  id: string;
  email: string;
  name: string;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  role: AuthRoleSummary;
  permissions: string[];
  branches: AuthBranchSummary[];
  impersonatedBy?: ImpersonatorSummary | null;
}

export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}

export const AUTH_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  phone: true,
  avatarUrl: true,
  isActive: true,
  tokenVersion: true,
  role: {
    select: {
      id: true,
      name: true,
      label: true,
      permissions: {
        select: {
          permission: {
            select: {
              key: true,
            },
          },
        },
      },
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

/** Flattens nested RolePermission rows into a list of permission keys. */
export function mapPermissions(
  rolePermissions: ReadonlyArray<{ permission: { key: string } }>,
): string[] {
  return rolePermissions.map((rp) => rp.permission.key);
}

/** Flattens nested UserBranch rows into clean branch summary objects. */
export function mapUserBranches(
  userBranches?: ReadonlyArray<{
    isDefault: boolean;
    branch: { id: string; code: string; name: string; isActive: boolean };
  }>,
): AuthBranchSummary[] {
  return (userBranches ?? []).map((ub) => ({
    id: ub.branch.id,
    code: ub.branch.code,
    name: ub.branch.name,
    isDefault: ub.isDefault,
    isActive: ub.branch.isActive,
  }));
}
