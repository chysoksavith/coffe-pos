import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { AuthenticatedUser } from '../types/auth.types.js';

/** Returns true if the user can access and manage all branches across the organization. */
export function canManageAllBranches(user: AuthenticatedUser): boolean {
  return (
    user.role?.name === 'super-admin' ||
    user.permissions.includes('branch:manage_all')
  );
}

/** Returns the list of branch IDs explicitly assigned to the user. */
export function getAssignedBranchIds(user: AuthenticatedUser): string[] {
  return (user.branches ?? []).map((b) => b.id);
}

/** Ensures the user is authorized to access the specified branchId. */
export function assertBranchAccess(
  user: AuthenticatedUser,
  branchId: string,
): void {
  if (canManageAllBranches(user)) {
    return;
  }

  const assignedIds = getAssignedBranchIds(user);
  if (!assignedIds.includes(branchId)) {
    throw new ForbiddenException('You do not have access to this branch');
  }
}

/** Ensures the user shares at least one branch with a target entity (e.g. a staff user). */
export function assertAnyBranchAccess(
  user: AuthenticatedUser,
  targetBranchIds: string[],
): void {
  if (canManageAllBranches(user)) {
    return;
  }

  const assignedIds = new Set(getAssignedBranchIds(user));
  const hasOverlap = targetBranchIds.some((id) => assignedIds.has(id));
  if (!hasOverlap) {
    throw new ForbiddenException('You do not have access to this branch');
  }
}

/** Resolves a safe Prisma branchId filter for branch-scoped list queries. */
export function resolveBranchScope(
  user: AuthenticatedUser,
  requestedBranchId?: string,
): string | { in: string[] } | undefined {
  if (requestedBranchId) {
    assertBranchAccess(user, requestedBranchId);
    return requestedBranchId;
  }

  if (canManageAllBranches(user)) {
    return undefined;
  }

  return { in: getAssignedBranchIds(user) };
}

/** Resolves and validates the target branchId for create/write operations. */
export function resolveWriteBranchId(
  user: AuthenticatedUser,
  requestedBranchId?: string,
): string {
  if (requestedBranchId) {
    assertBranchAccess(user, requestedBranchId);
    return requestedBranchId;
  }

  const defaultBranch =
    user.branches?.find((b) => b.isDefault) ?? user.branches?.[0];
  if (!defaultBranch) {
    throw new BadRequestException('branchId is required');
  }

  return defaultBranch.id;
}

/** Builds a ready-to-spread Prisma where fragment for branch-scoped models. */
export function buildBranchScopedWhere(
  user: AuthenticatedUser,
  requestedBranchId?: string,
): { branchId?: string | { in: string[] } } {
  const scope = resolveBranchScope(user, requestedBranchId);
  return scope !== undefined ? { branchId: scope } : {};
}
