import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CategoriesService } from './categories.service.js';

describe('CategoriesService', () => {
  const prisma = {
    category: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    $transaction: vi.fn(),
  };

  let service: CategoriesService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation((cb: (tx: unknown) => unknown) =>
      cb(prisma),
    );
    service = new CategoriesService(prisma as never);
  });

  it('rejects deleting a category that still has linked products', async () => {
    prisma.category.findUnique.mockResolvedValue({
      id: 'cat-1',
      nameEn: 'Espresso',
      _count: { products: 3 },
    });

    await expect(service.deleteCategory('cat-1')).rejects.toThrow(
      BadRequestException,
    );
    expect(prisma.category.delete).not.toHaveBeenCalled();
  });

  it('throws NotFoundException when fetching missing category', async () => {
    prisma.category.findUnique.mockResolvedValue(null);

    await expect(service.getCategoryById('missing')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('creates a trimmed category with defaults', async () => {
    prisma.category.create.mockResolvedValue({
      id: 'cat-2',
      nameEn: 'Cold Brew',
      nameKm: null,
      icon: null,
      sortOrder: 0,
      isActive: true,
      _count: { products: 0 },
    });

    const result = await service.createCategory({ nameEn: '  Cold Brew  ' });
    expect(result.nameEn).toBe('Cold Brew');
    expect(prisma.category.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          nameEn: 'Cold Brew',
          sortOrder: 0,
          isActive: true,
        }),
      }),
    );
  });
});
