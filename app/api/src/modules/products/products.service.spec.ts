import { ConflictException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProductsService } from './products.service.js';

describe('ProductsService', () => {
  const prisma = {
    product: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    category: {
      findUnique: vi.fn(),
    },
    modifierGroup: {
      findMany: vi.fn(),
    },
    $transaction: vi.fn(),
  };

  let service: ProductsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ProductsService(prisma as never);
  });

  it('rejects duplicate SKU on create', async () => {
    prisma.product.findUnique.mockResolvedValue({ id: 'existing-1' });
    prisma.category.findUnique.mockResolvedValue({ id: 'cat-1' });

    await expect(
      service.createProduct({
        sku: 'cof-latte',
        nameEn: 'Latte',
        basePriceCents: 250,
        categoryId: 'cat-1',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('enforces a single default variant and uppercases SKU', async () => {
    prisma.product.findUnique.mockResolvedValue(null);
    prisma.category.findUnique.mockResolvedValue({ id: 'cat-1' });
    prisma.product.create.mockResolvedValue({ id: 'prod-1', sku: 'COF-MOCHA' });

    await service.createProduct({
      sku: ' cof-mocha ',
      nameEn: 'Mocha',
      basePriceCents: 300,
      categoryId: 'cat-1',
      variants: [
        { nameEn: 'Hot S', priceDeltaCents: 0, isDefault: true },
        { nameEn: 'Iced M', priceDeltaCents: 25, isDefault: true },
      ],
    });

    expect(prisma.product.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          sku: 'COF-MOCHA',
          variants: {
            create: [
              expect.objectContaining({ nameEn: 'Hot S', isDefault: true }),
              expect.objectContaining({ nameEn: 'Iced M', isDefault: false }),
            ],
          },
        }),
      }),
    );
  });
});
