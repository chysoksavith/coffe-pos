import type { Request } from 'express';

export interface AuthRoleSummary {
  id: string;
  name: string;
  label: string;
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
} as const;

/** Flattens nested RolePermission rows into a list of permission keys. */
export function mapPermissions(
  rolePermissions: ReadonlyArray<{ permission: { key: string } }>,
): string[] {
  return rolePermissions.map((rp) => rp.permission.key);
}
