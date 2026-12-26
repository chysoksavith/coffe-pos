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

/** Resolves a seed account password, enforcing strong env passwords in production. */
function resolveSeedPassword(
  envValue: string | undefined,
  envName: string,
  isProduction: boolean,
): string {
  const trimmed = envValue?.trim();
  if (isProduction) {
    if (!trimmed || trimmed.length < 12) {
      throw new Error(
        `${envName} must be set to at least 12 characters in production`,
      );
    }
    return trimmed;
  }
  return trimmed || '123';
}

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

  const isProduction = process.env.NODE_ENV === 'production';
  const resetPasswords = process.env.SEED_RESET_PASSWORDS === 'true';

  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? 'admin@coffepos.local')
    .trim()
    .toLowerCase();
  const adminPassword = resolveSeedPassword(
    process.env.SEED_ADMIN_PASSWORD,
    'SEED_ADMIN_PASSWORD',
    isProduction,
  );
  const passwordHash = await argon2.hash(adminPassword);

  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      ...(resetPasswords ? { passwordHash } : {}),
      roleId: adminRole.id,
      isActive: true,
    },
    create: {
      email: adminEmail,
      name: 'Coffe POS Admin',
      passwordHash,
      roleId: adminRole.id,
      isActive: true,
    },
  });

  const admin2Email = (process.env.SEED_ADMIN2_EMAIL ?? 'admin2@coffepos.local')
    .trim()
    .toLowerCase();
  const admin2User = await prisma.user.upsert({
    where: { email: admin2Email },
    update: {
      ...(resetPasswords ? { passwordHash } : {}),
      roleId: adminRole.id,
      isActive: true,
    },
    create: {
      email: admin2Email,
      name: 'BKK1 Branch Admin',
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
  const superAdminPassword = resolveSeedPassword(
    process.env.SEED_SUPER_ADMIN_PASSWORD,
    'SEED_SUPER_ADMIN_PASSWORD',
    isProduction,
  );
  const superAdminPasswordHash = await argon2.hash(superAdminPassword);

  await prisma.user.deleteMany({
    where: { email: 'superadmin@coffepos.local' },
  });

  const superAdminUser = await prisma.user.upsert({
    where: { email: superAdminEmail },
    update: {
      ...(resetPasswords ? { passwordHash: superAdminPasswordHash } : {}),
      roleId: superAdminRole.id,
      isActive: true,
    },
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

  const bkk1Branch = await prisma.branch.upsert({
    where: { code: 'BR-02' },
    update: {},
    create: {
      code: 'BR-02',
      name: 'BKK1 Branch',
      address: 'Boeung Keng Kang 1, Phnom Penh',
      timezone: 'Asia/Phnom_Penh',
      currency: 'USD',
      exchangeRateKhr: 4100,
      taxRateBps: 0,
      isActive: true,
    },
  });

  // Super-admin is global (not scoped under any branch), while each admin owns a distinct branch.
  await prisma.userBranch.deleteMany({
    where: {
      userId: { in: [superAdminUser.id, adminUser.id, admin2User.id] },
    },
  });

  await prisma.userBranch.createMany({
    data: [
      { userId: adminUser.id, branchId: mainBranch.id, isDefault: true },
      { userId: admin2User.id, branchId: bkk1Branch.id, isDefault: true },
    ],
    skipDuplicates: true,
  });

  await seedStarterCatalog();

  console.log(
    `Seeded ${PERMISSIONS.length} permissions, 5 system roles, branches (${mainBranch.code}, ${bkk1Branch.code}), branch admins (${adminEmail}, ${admin2Email}), and global super-admin (${superAdminEmail}).`,
  );
}

/** Seeds an initial coffee menu catalog (categories, modifiers, sample drinks) if none exist yet. */
async function seedStarterCatalog() {
  const existingCategories = await prisma.category.count();
  if (existingCategories > 0) return;

  const espressoCat = await prisma.category.create({
    data: {
      nameEn: 'Espresso & Coffee',
      nameKm: 'អេសប្រេសសូ និង កាហ្វេ',
      icon: 'fa-solid fa-mug-hot',
      sortOrder: 1,
    },
  });

  const teaCat = await prisma.category.create({
    data: {
      nameEn: 'Tea & Matcha',
      nameKm: 'តែ និង ម៉ាត់ឆា',
      icon: 'fa-solid fa-leaf',
      sortOrder: 2,
    },
  });

  const frappeCat = await prisma.category.create({
    data: {
      nameEn: 'Frappe & Blended',
      nameKm: 'ហ្វ្រាប៉េ និង ភេសជ្ជៈក្រឡុក',
      icon: 'fa-solid fa-blender',
      sortOrder: 3,
    },
  });

  const bakeryCat = await prisma.category.create({
    data: {
      nameEn: 'Bakery & Snacks',
      nameKm: 'នំប៉័ង និង អាហារសម្រន់',
      icon: 'fa-solid fa-bread-slice',
      sortOrder: 4,
    },
  });

  const sugarGroup = await prisma.modifierGroup.create({
    data: {
      nameEn: 'Sugar Level',
      nameKm: 'កម្រិតស្ករ',
      isRequired: true,
      minSelect: 1,
      maxSelect: 1,
      sortOrder: 1,
      options: {
        create: [
          { nameEn: '0% No Sugar', nameKm: '០% អត់ស្ករ', priceDeltaCents: 0, sortOrder: 1 },
          { nameEn: '25% Less Sweet', nameKm: '២៥% ផ្អែមតិច', priceDeltaCents: 0, sortOrder: 2 },
          { nameEn: '50% Half Sweet', nameKm: '៥០% ផ្អែមល្មម', priceDeltaCents: 0, sortOrder: 3 },
          { nameEn: '100% Normal', nameKm: '១០០% ធម្មតា', priceDeltaCents: 0, sortOrder: 4 },
        ],
      },
    },
  });

  const iceGroup = await prisma.modifierGroup.create({
    data: {
      nameEn: 'Ice Level',
      nameKm: 'កម្រិតទឹកកក',
      isRequired: false,
      minSelect: 0,
      maxSelect: 1,
      sortOrder: 2,
      options: {
        create: [
          { nameEn: 'No Ice', nameKm: 'អត់ទឹកកក', priceDeltaCents: 0, sortOrder: 1 },
          { nameEn: 'Less Ice', nameKm: 'ទឹកកកតិច', priceDeltaCents: 0, sortOrder: 2 },
          { nameEn: 'Normal Ice', nameKm: 'ទឹកកកធម្មតា', priceDeltaCents: 0, sortOrder: 3 },
          { nameEn: 'Extra Ice', nameKm: 'ទឹកកកច្រើន', priceDeltaCents: 0, sortOrder: 4 },
        ],
      },
    },
  });

  const toppingsGroup = await prisma.modifierGroup.create({
    data: {
      nameEn: 'Milk & Toppings',
      nameKm: 'ទឹកដោះគោ និង ថបភីង',
      isRequired: false,
      minSelect: 0,
      maxSelect: 4,
      sortOrder: 3,
      options: {
        create: [
          { nameEn: 'Extra Espresso Shot', nameKm: 'បន្ថែមកាហ្វេ ១ ស៊ុត', priceDeltaCents: 75, sortOrder: 1 },
          { nameEn: 'Oat Milk', nameKm: 'ទឹកដោះគោស្រូវសាឡី', priceDeltaCents: 75, sortOrder: 2 },
          { nameEn: 'Whipped Cream', nameKm: 'ក្រែម', priceDeltaCents: 50, sortOrder: 3 },
          { nameEn: 'Brown Sugar Boba', nameKm: 'គុជស្ករត្នោត', priceDeltaCents: 50, sortOrder: 4 },
        ],
      },
    },
  });

  await prisma.product.create({
    data: {
      sku: 'COF-LATTE',
      nameEn: 'Signature Latte',
      nameKm: 'ឡាតេពិសេស',
      description: 'Double espresso with silky steamed or iced milk.',
      basePriceCents: 250,
      categoryId: espressoCat.id,
      variants: {
        create: [
          { nameEn: 'Hot S', nameKm: 'ក្ដៅ តូច', priceDeltaCents: 0, isDefault: false, sortOrder: 1 },
          { nameEn: 'Iced M', nameKm: 'ត្រជាក់ កណ្ដាល', priceDeltaCents: 25, isDefault: true, sortOrder: 2 },
          { nameEn: 'Iced L', nameKm: 'ត្រជាក់ ធំ', priceDeltaCents: 75, isDefault: false, sortOrder: 3 },
        ],
      },
      modifierGroups: {
        create: [
          { groupId: sugarGroup.id, sortOrder: 1 },
          { groupId: iceGroup.id, sortOrder: 2 },
          { groupId: toppingsGroup.id, sortOrder: 3 },
        ],
      },
    },
  });

  await prisma.product.create({
    data: {
      sku: 'COF-AMER',
      nameEn: 'Americano',
      nameKm: 'អាមេរិកាណូ',
      description: 'Rich espresso shots over hot or chilled filtered water.',
      basePriceCents: 200,
      categoryId: espressoCat.id,
      variants: {
        create: [
          { nameEn: 'Hot S', nameKm: 'ក្ដៅ តូច', priceDeltaCents: 0, isDefault: false, sortOrder: 1 },
          { nameEn: 'Iced M', nameKm: 'ត្រជាក់ កណ្ដាល', priceDeltaCents: 25, isDefault: true, sortOrder: 2 },
          { nameEn: 'Iced L', nameKm: 'ត្រជាក់ ធំ', priceDeltaCents: 50, isDefault: false, sortOrder: 3 },
        ],
      },
      modifierGroups: {
        create: [
          { groupId: sugarGroup.id, sortOrder: 1 },
          { groupId: iceGroup.id, sortOrder: 2 },
          { groupId: toppingsGroup.id, sortOrder: 3 },
        ],
      },
    },
  });

  await prisma.product.create({
    data: {
      sku: 'TEA-MATCHA',
      nameEn: 'Uji Matcha Latte',
      nameKm: 'ម៉ាត់ឆាឡាតេ',
      description: 'Ceremonial-grade Japanese matcha whisked with creamy milk.',
      basePriceCents: 300,
      categoryId: teaCat.id,
      variants: {
        create: [
          { nameEn: 'Hot M', nameKm: 'ក្ដៅ កណ្ដាល', priceDeltaCents: 0, isDefault: false, sortOrder: 1 },
          { nameEn: 'Iced M', nameKm: 'ត្រជាក់ កណ្ដាល', priceDeltaCents: 25, isDefault: true, sortOrder: 2 },
          { nameEn: 'Frappe L', nameKm: 'ក្រឡុក ធំ', priceDeltaCents: 75, isDefault: false, sortOrder: 3 },
        ],
      },
      modifierGroups: {
        create: [
          { groupId: sugarGroup.id, sortOrder: 1 },
          { groupId: iceGroup.id, sortOrder: 2 },
          { groupId: toppingsGroup.id, sortOrder: 3 },
        ],
      },
    },
  });

  await prisma.product.create({
    data: {
      sku: 'FRP-MOCHA',
      nameEn: 'Mocha Frappe',
      nameKm: 'ម៉ូកាហ្វ្រាប៉េ',
      description: 'Blended espresso, dark cocoa, and ice topped with cream.',
      basePriceCents: 350,
      categoryId: frappeCat.id,
      variants: {
        create: [
          { nameEn: 'Frappe M', nameKm: 'ក្រឡុក កណ្ដាល', priceDeltaCents: 0, isDefault: true, sortOrder: 1 },
          { nameEn: 'Frappe L', nameKm: 'ក្រឡុក ធំ', priceDeltaCents: 50, isDefault: false, sortOrder: 2 },
        ],
      },
      modifierGroups: {
        create: [
          { groupId: sugarGroup.id, sortOrder: 1 },
          { groupId: toppingsGroup.id, sortOrder: 2 },
        ],
      },
    },
  });

  await prisma.product.create({
    data: {
      sku: 'BAK-CROIS',
      nameEn: 'Butter Croissant',
      nameKm: 'នំក្រូសង់ប័រ',
      description: 'Flaky French-style butter croissant baked fresh daily.',
      basePriceCents: 225,
      categoryId: bakeryCat.id,
    },
  });

  // Default Walk-In customer for anonymous POS orders (loyalty points skipped when isWalkIn is true)
  await prisma.customer.upsert({
    where: { code: 'WALK-IN' },
    update: { name: 'Walk-In Customer', isWalkIn: true, isActive: true },
    create: {
      code: 'WALK-IN',
      name: 'Walk-In Customer',
      isWalkIn: true,
      isActive: true,
      pointsBalance: 0,
    },
  });
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
