import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { AuthenticatedUser } from '../types/auth.types.js';
import {
  assertAnyBranchAccess,
  assertBranchAccess,
  buildBranchScopedWhere,
  canManageAllBranches,
  resolveBranchScope,
  resolveWriteBranchId,
} from './branch-access.js';

/** Builds a test AuthenticatedUser fixture with custom role, permissions, and branches. */
function makeUser(
  overrides: Partial<AuthenticatedUser> = {},
): AuthenticatedUser {
  return {
    id: 'u1',
    email: 'staff@coffepos.local',
    name: 'Staff',
    phone: null,
    avatarUrl: null,
    isActive: true,
    role: { id: 'r1', name: 'cashier', label: 'Cashier' },
    permissions: ['branch:read'],
    branches: [
      {
        id: 'branch-a',
        code: 'BR-A',
        name: 'Branch A',
        isDefault: true,
        isActive: true,
      },
    ],
    ...overrides,
  };
}

describe('branch-access utilities', () => {
  it('allows super-admin or branch:manage_all to access any branch', () => {
    const superAdmin = makeUser({
      role: { id: 'r0', name: 'super-admin', label: 'Super Admin' },
      permissions: [],
      branches: [],
    });
    const hqAdmin = makeUser({
      permissions: ['branch:manage_all'],
      branches: [],
    });

    expect(canManageAllBranches(superAdmin)).toBe(true);
    expect(canManageAllBranches(hqAdmin)).toBe(true);
    expect(() => assertBranchAccess(superAdmin, 'branch-b')).not.toThrow();
    expect(resolveBranchScope(hqAdmin)).toBeUndefined();
    expect(buildBranchScopedWhere(superAdmin)).toEqual({});
  });

  it('blocks branch-a staff from accessing or writing to branch-b', () => {
    const staffA = makeUser();

    expect(() => assertBranchAccess(staffA, 'branch-a')).not.toThrow();
    expect(() => assertBranchAccess(staffA, 'branch-b')).toThrow(
      ForbiddenException,
    );
    expect(() => assertAnyBranchAccess(staffA, ['branch-b'])).toThrow(
      ForbiddenException,
    );
    expect(() => resolveWriteBranchId(staffA, 'branch-b')).toThrow(
      ForbiddenException,
    );
  });

  it('auto-resolves branch-a on create when branchId is omitted', () => {
    const staffA = makeUser();
    const unassigned = makeUser({ branches: [] });

    expect(resolveWriteBranchId(staffA)).toBe('branch-a');
    expect(resolveWriteBranchId(staffA, 'branch-a')).toBe('branch-a');
    expect(() => resolveWriteBranchId(unassigned)).toThrow(BadRequestException);
  });

  it('scopes list queries to assigned branch IDs for branch-scoped staff', () => {
    const staffA = makeUser();

    expect(resolveBranchScope(staffA)).toEqual({ in: ['branch-a'] });
    expect(buildBranchScopedWhere(staffA)).toEqual({
      branchId: { in: ['branch-a'] },
    });
    expect(resolveBranchScope(staffA, 'branch-a')).toBe('branch-a');
    expect(() => resolveBranchScope(staffA, 'branch-b')).toThrow(
      ForbiddenException,
    );
  });
});
