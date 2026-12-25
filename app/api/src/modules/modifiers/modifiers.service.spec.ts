import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ModifiersService } from './modifiers.service.js';

describe('ModifiersService', () => {
  const prisma = {
    modifierGroup: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    modifierOption: {
      deleteMany: vi.fn(),
      createMany: vi.fn(),
    },
    $transaction: vi.fn(),
  };

  let service: ModifiersService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ModifiersService(prisma as never);
  });

  it('rejects creating a modifier group where minSelect > maxSelect', async () => {
    await expect(
      service.createModifierGroup({
        nameEn: 'Toppings',
        minSelect: 3,
        maxSelect: 1,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects required modifier group with minSelect = 0', async () => {
    await expect(
      service.createModifierGroup({
        nameEn: 'Sugar Level',
        isRequired: true,
        minSelect: 0,
        maxSelect: 1,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates a modifier group with normalized options', async () => {
    prisma.modifierGroup.create.mockResolvedValue({
      id: 'grp-1',
      nameEn: 'Sugar Level',
      options: [{ id: 'opt-1', nameEn: '50% Sugar', priceDeltaCents: 0 }],
    });

    await service.createModifierGroup({
      nameEn: ' Sugar Level ',
      isRequired: true,
      minSelect: 1,
      maxSelect: 1,
      options: [{ nameEn: ' 50% Sugar ', priceDeltaCents: 0 }],
    });

    expect(prisma.modifierGroup.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          nameEn: 'Sugar Level',
          isRequired: true,
          minSelect: 1,
          maxSelect: 1,
          options: {
            create: [
              {
                nameEn: '50% Sugar',
                nameKm: null,
                priceDeltaCents: 0,
                sortOrder: 0,
                isActive: true,
              },
            ],
          },
        }),
      }),
    );
  });
});
