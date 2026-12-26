import { pathToFileURL } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

export const PERMISSIONS = [
  { key: 'branch:read', group: 'branches', description: 'View assigned branches' },
  { key: 'branch:manage', group: 'branches', description: 'Create, edit, or deactivate branches' },
  {
    key: 'branch:manage_all',
    group: 'branches',
    description: 'Access and manage all branches across the organization',
  },
  { key: 'user:read', group: 'users', description: 'View staff and user accounts' },
  {
    key: 'user:manage',
    group: 'users',
    description: 'Create staff, assign roles, reset passwords, or toggle account status',
  },
  { key: 'role:read', group: 'roles', description: 'View roles and permissions' },
  { key: 'role:manage', group: 'roles', description: 'Create, edit, or delete roles' },
  {
    key: 'menu:read',
    group: 'menu',
    description: 'View menu categories, products, modifiers, and branch menus',
  },
  {
    key: 'menu:manage',
    group: 'menu',
    description: 'Create, edit, or delete global menu categories, products, and modifiers',
  },
  {
    key: 'branch_menu:manage',
    group: 'menu',
    description: 'Update per-branch product availability, out-of-stock status, and price overrides',
  },
  {
    key: 'shift:read',
    group: 'shifts',
    description: 'View current shift status, shift history, and Z-report summaries',
  },
  {
    key: 'shift:manage',
    group: 'shifts',
    description: 'Open and close cash drawer shifts and record petty cash movements',
  },
  {
    key: 'customer_display:manage',
    group: 'pos',
    description: 'Create and control optional customer-facing display sessions for a branch',
  },
  {
    key: 'customer:read',
    group: 'customers',
    description: 'View customer profiles and loyalty point balances',
  },
  {
    key: 'customer:manage',
    group: 'customers',
    description: 'Create, edit, or deactivate customer profiles',
  },
  {
    key: 'order:read',
    group: 'orders',
    description: 'View branch orders, receipts, and payment records',
  },
  {
    key: 'order:create',
    group: 'orders',
    description: 'Create POS orders and process customer payments',
  },
  {
    key: 'order:void',
    group: 'orders',
    description: 'Void or refund completed orders',
  },
  {
    key: 'report:read',
    group: 'reports',
    description: 'View multi-branch sales reports, top products, and export accounting CSVs',
  },
  {
    key: 'error-log:read',
    group: 'monitoring',
    description: 'View API and Web error logs and monitoring stats',
  },
  {
    key: 'error-log:manage',
    group: 'monitoring',
    description: 'Clean up or clear recorded error logs',
  },
  {
    key: 'activity-log:read',
    group: 'monitoring',
    description: 'View audit and activity logs and monitoring stats',
  },
  {
    key: 'activity-log:manage',
    group: 'monitoring',
    description: 'Clean up or clear recorded activity logs',
  },
] as const;

export const ROLE_PERMISSION_PRESETS: Record<string, readonly string[]> = {
  'branch-manager': [
    'branch:read',
    'user:read',
    'menu:read',
    'branch_menu:manage',
    'shift:read',
    'shift:manage',
    'customer:read',
    'customer:manage',
    'order:read',
    'order:create',
    'order:void',
    'report:read',
    'customer_display:manage',
  ],
  cashier: [
    'branch:read',
    'menu:read',
    'shift:read',
    'shift:manage',
    'customer:read',
    'customer:manage',
    'order:read',
    'order:create',
    'customer_display:manage',
  ],
  barista: ['branch:read', 'menu:read', 'order:read'],
};

/** Upserts defined permissions, removes stale ones, and syncs system roles. */
export async function seedPermissions(prisma: PrismaClient) {
  const validKeys = PERMISSIONS.map((perm) => perm.key);

  await prisma.permission.deleteMany({
    where: { key: { notIn: validKeys } },
  });

  const permissionsByKey = new Map<string, string>();

  for (const perm of PERMISSIONS) {
    const record = await prisma.permission.upsert({
      where: { key: perm.key },
      update: { group: perm.group, description: perm.description },
      create: perm,
    });
    permissionsByKey.set(record.key, record.id);
  }

  const allPermissionIds = Array.from(permissionsByKey.values());
  const branchScopedAdminPermissionIds = PERMISSIONS.filter(
    (perm) => perm.key !== 'branch:manage_all',
  )
    .map((perm) => permissionsByKey.get(perm.key))
    .filter((id): id is string => Boolean(id));

  const superAdminRole = await prisma.role.findUnique({
    where: { name: 'super-admin' },
    select: { id: true },
  });

  if (superAdminRole && allPermissionIds.length > 0) {
    await prisma.rolePermission.createMany({
      data: allPermissionIds.map((permissionId) => ({
        roleId: superAdminRole.id,
        permissionId,
      })),
      skipDuplicates: true,
    });
  }

  // Branch admins get all module permissions except cross-branch `branch:manage_all`.
  const adminRole = await prisma.role.findUnique({
    where: { name: 'admin' },
    select: { id: true },
  });

  if (adminRole) {
    await prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({
        where: {
          roleId: adminRole.id,
          permissionId: { notIn: branchScopedAdminPermissionIds },
        },
      });
      if (branchScopedAdminPermissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: branchScopedAdminPermissionIds.map((permissionId) => ({
            roleId: adminRole.id,
            permissionId,
          })),
          skipDuplicates: true,
        });
      }
    });
  }

  for (const [roleName, keys] of Object.entries(ROLE_PERMISSION_PRESETS)) {
    const role = await prisma.role.findUnique({
      where: { name: roleName },
      select: { id: true, isSystem: true },
    });
    if (!role) continue;

    const targetIds = keys
      .map((key) => permissionsByKey.get(key))
      .filter((id): id is string => Boolean(id));

    await prisma.$transaction(async (tx) => {
      if (role.isSystem) {
        await tx.rolePermission.deleteMany({
          where: {
            roleId: role.id,
            permissionId: { notIn: targetIds },
          },
        });
      }

      if (targetIds.length > 0) {
        await tx.rolePermission.createMany({
          data: targetIds.map((permissionId) => ({
            roleId: role.id,
            permissionId,
          })),
          skipDuplicates: true,
        });
      }
    });
  }

  return permissionsByKey;
}

/** Runs standalone permission seeding when executed directly from CLI. */
async function runStandalone() {
  try {
    process.loadEnvFile();
  } catch {
    // .env file is optional when DATABASE_URL is already set
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is required to run permission seed');
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    await seedPermissions(prisma);
    console.log(
      `Seeded ${PERMISSIONS.length} permissions and synced system roles.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

const isDirectRun =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  await runStandalone();
}
