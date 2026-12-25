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
    productVariant: {
      update: vi.fn(),
      create: vi.fn(),
      deleteMany: vi.fn(),
    },
    $transaction: vi.fn(),
  };

  let service: ProductsService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation((cb: (tx: unknown) => unknown) =>
      cb(prisma),
    );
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

  it('preserves existing variant IDs when updating a product', async () => {
    prisma.product.findUnique.mockResolvedValue({
      id: 'prod-1',
      sku: 'COF-LATTE',
      categoryId: 'cat-1',
      variants: [
        { id: 'var-keep', nameEn: 'Hot S' },
        { id: 'var-remove', nameEn: 'Hot L' },
      ],
    });
    prisma.product.update.mockResolvedValue({ id: 'prod-1' });

    await service.updateProduct('prod-1', {
      variants: [
        { id: 'var-keep', nameEn: 'Hot Small', priceDeltaCents: 0, isDefault: true },
        { nameEn: 'Iced M', priceDeltaCents: 50, isDefault: false },
      ],
    });

    expect(prisma.productVariant.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'var-keep' },
        data: expect.objectContaining({ nameEn: 'Hot Small' }),
      }),
    );
    expect(prisma.productVariant.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ productId: 'prod-1', nameEn: 'Iced M' }),
      }),
    );
    expect(prisma.productVariant.deleteMany).toHaveBeenCalledWith({
      where: { productId: 'prod-1', id: { in: ['var-remove'] } },
    });
  });
});
