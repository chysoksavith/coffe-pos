import { PrismaPg } from '@prisma/adapter-pg';
import argon2 from 'argon2';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PERMISSIONS, seedPermissions } from './seed-permissions.js';

try {
  process.loadEnvFile();
} catch {
  // .env file is optional when DATABASE_URL is already set
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is not set');
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

/** Seeds POS system roles, permissions, and initial admin/super-admin accounts. */
async function main() {
  const superAdminRole = await prisma.role.upsert({
    where: { name: 'super-admin' },
    update: { isSystem: true, isDefault: false },
    create: {
      name: 'super-admin',
      label: 'Super Administrator',
      description: 'Unrestricted access across all branches and system settings',
      isSystem: true,
      isDefault: false,
    },
  });

  const adminRole = await prisma.role.upsert({
    where: { name: 'admin' },
    update: { isSystem: true, isDefault: false },
    create: {
      name: 'admin',
      label: 'Administrator',
      description: 'Full POS system management access',
      isSystem: true,
      isDefault: false,
    },
  });

  await prisma.role.upsert({
    where: { name: 'branch-manager' },
    update: { isSystem: true, isDefault: false },
    create: {
      name: 'branch-manager',
      label: 'Branch Manager',
      description: 'Manages assigned branch operations, shifts, inventory, and reports',
      isSystem: true,
      isDefault: false,
    },
  });

  await prisma.role.upsert({
    where: { name: 'cashier' },
    update: { isSystem: true, isDefault: true },
    create: {
      name: 'cashier',
      label: 'Cashier',
      description: 'POS checkout, payments, and shift operations',
      isSystem: true,
      isDefault: true,
    },
  });

  await prisma.role.upsert({
    where: { name: 'barista' },
    update: { isSystem: true, isDefault: false },
    create: {
      name: 'barista',
      label: 'Barista',
      description: 'Views menu and order preparation queue',
      isSystem: true,
      isDefault: false,
    },
  });

  await seedPermissions(prisma);

  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? 'admin@coffepos.local')
    .trim()
    .toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? '123';
  const passwordHash = await argon2.hash(adminPassword);

  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    update: { passwordHash, roleId: adminRole.id, isActive: true },
    create: {
      email: adminEmail,
      name: 'Coffe POS Admin',
      passwordHash,
      roleId: adminRole.id,
      isActive: true,
    },
  });

  const superAdminEmail = (
    process.env.SEED_SUPER_ADMIN_EMAIL ?? 'superadmin@superadmin.com'
  )
    .trim()
    .toLowerCase();
  const superAdminPassword = process.env.SEED_SUPER_ADMIN_PASSWORD ?? '123';
  const superAdminPasswordHash = await argon2.hash(superAdminPassword);

  await prisma.user.deleteMany({
    where: { email: 'superadmin@coffepos.local' },
  });

  const superAdminUser = await prisma.user.upsert({
    where: { email: superAdminEmail },
    update: { passwordHash: superAdminPasswordHash, roleId: superAdminRole.id, isActive: true },
    create: {
      email: superAdminEmail,
      name: 'Super Admin',
      passwordHash: superAdminPasswordHash,
      roleId: superAdminRole.id,
      isActive: true,
    },
  });

  const mainBranch = await prisma.branch.upsert({
    where: { code: 'HQ-01' },
    update: {},
    create: {
      code: 'HQ-01',
      name: 'Main Branch',
      address: 'Phnom Penh, Cambodia',
      timezone: 'Asia/Phnom_Penh',
      currency: 'USD',
      exchangeRateKhr: 4100,
      taxRateBps: 0,
      isActive: true,
    },
  });

  await prisma.userBranch.createMany({
    data: [
      { userId: adminUser.id, branchId: mainBranch.id, isDefault: true },
      { userId: superAdminUser.id, branchId: mainBranch.id, isDefault: true },
    ],
    skipDuplicates: true,
  });

  console.log(
    `Seeded ${PERMISSIONS.length} permissions, 5 system roles, default branch (${mainBranch.code}), and admin users (${adminEmail}, ${superAdminEmail}).`,
  );
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
