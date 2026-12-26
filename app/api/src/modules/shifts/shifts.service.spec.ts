import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import {
  CashMovementType,
  ShiftStatus,
} from '../../generated/prisma/client.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import {
  ShiftsService,
  computeShiftCashSummary,
} from './shifts.service.js';

const cashierUser: AuthenticatedUser = {
  id: 'user-cashier-1',
  email: 'cashier@coffepos.local',
  name: 'Sokha',
  phone: null,
  avatarUrl: null,
  isActive: true,
  role: { id: 'role-cashier', name: 'cashier', label: 'Cashier' },
  permissions: ['branch:read', 'menu:read', 'shift:read', 'shift:manage'],
  branches: [
    {
      id: 'branch-1',
      code: 'HQ-01',
      name: 'Main Branch',
      isDefault: true,
      isActive: true,
    },
  ],
};

describe('computeShiftCashSummary', () => {
  it('computes expected cash and variance accurately in integer cents', () => {
    const summary = computeShiftCashSummary({
      openingCashCents: 10000,
      cashSalesCents: 4550,
      cashRefundsCents: 500,
      cashMovements: [
        { type: CashMovementType.PAY_IN, amountCents: 2000 },
        { type: CashMovementType.PAY_OUT, amountCents: 1250 },
      ],
      countedCashCents: 14700,
    });

    expect(summary.payInCents).toBe(2000);
    expect(summary.payOutCents).toBe(1250);
    expect(summary.netCashMovementsCents).toBe(750);
    expect(summary.expectedCashCents).toBe(14800);
    expect(summary.varianceCents).toBe(-100);
  });

  it('returns null variance while shift is still open', () => {
    const summary = computeShiftCashSummary({
      openingCashCents: 5000,
      cashMovements: [{ type: CashMovementType.PAY_IN, amountCents: 1000 }],
      countedCashCents: null,
    });

    expect(summary.expectedCashCents).toBe(6000);
    expect(summary.varianceCents).toBeNull();
  });
});

describe('ShiftsService', () => {
  it('prevents opening a second concurrent shift for the same cashier and branch', async () => {
    const tx = {
      shift: {
        findFirst: vi.fn().mockResolvedValue({ id: 'shift-open-1' }),
        create: vi.fn(),
      },
    };
    const prisma = {
      branch: {
        findUnique: vi.fn().mockResolvedValue({ id: 'branch-1', isActive: true }),
      },
      $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) =>
        fn(tx),
      ),
    } as unknown as PrismaService;

    const service = new ShiftsService(prisma);

    await expect(
      service.openShift(
        { branchId: 'branch-1', openingCashCents: 10000 },
        cashierUser,
      ),
    ).rejects.toThrow(ConflictException);
    expect(tx.shift.create).not.toHaveBeenCalled();
  });

  it('rejects opening a shift in an unassigned branch', async () => {
    const prisma = {} as unknown as PrismaService;
    const service = new ShiftsService(prisma);

    await expect(
      service.openShift(
        { branchId: 'branch-other', openingCashCents: 5000 },
        cashierUser,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects cash movement on a closed shift', async () => {
    const tx = {
      shift: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'shift-1',
          branchId: 'branch-1',
          status: ShiftStatus.CLOSED,
        }),
      },
      cashMovement: {
        create: vi.fn(),
      },
    };
    const prisma = {
      $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) =>
        fn(tx),
      ),
    } as unknown as PrismaService;

    const service = new ShiftsService(prisma);

    await expect(
      service.addCashMovement(
        'shift-1',
        {
          type: CashMovementType.PAY_OUT,
          amountCents: 500,
          reason: 'Ice delivery',
        },
        cashierUser,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(tx.cashMovement.create).not.toHaveBeenCalled();
  });

  it('closes an open shift and persists expectedCashCents and varianceCents inside a transaction', async () => {
    const updatedShift = {
      id: 'shift-1',
      branchId: 'branch-1',
      cashierId: 'user-cashier-1',
      openedAt: new Date('2026-12-25T08:00:00Z'),
      closedAt: new Date('2026-12-25T16:00:00Z'),
      openingCashCents: 10000,
      expectedCashCents: 11500,
      countedCashCents: 11800,
      varianceCents: 300,
      notes: 'Over by $3',
      status: ShiftStatus.CLOSED,
      createdAt: new Date('2026-12-25T08:00:00Z'),
      updatedAt: new Date('2026-12-25T16:00:00Z'),
      branch: {
        id: 'branch-1',
        code: 'HQ-01',
        name: 'Main Branch',
        currency: 'USD',
        exchangeRateKhr: 4100,
      },
      cashier: {
        id: 'user-cashier-1',
        name: 'Sokha',
        email: 'cashier@coffepos.local',
      },
      cashMovements: [
        {
          id: 'cm-1',
          shiftId: 'shift-1',
          type: CashMovementType.PAY_IN,
          amountCents: 2000,
          reason: 'Extra change',
          createdById: 'user-cashier-1',
          createdAt: new Date('2026-12-25T09:00:00Z'),
          createdBy: {
            id: 'user-cashier-1',
            name: 'Sokha',
            email: 'cashier@coffepos.local',
          },
        },
        {
          id: 'cm-2',
          shiftId: 'shift-1',
          type: CashMovementType.PAY_OUT,
          amountCents: 500,
          reason: 'Milk run',
          createdById: 'user-cashier-1',
          createdAt: new Date('2026-12-25T10:00:00Z'),
          createdBy: {
            id: 'user-cashier-1',
            name: 'Sokha',
            email: 'cashier@coffepos.local',
          },
        },
      ],
    };

    const tx = {
      shift: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'shift-1',
          branchId: 'branch-1',
          openingCashCents: 10000,
          notes: null,
          status: ShiftStatus.OPEN,
          cashMovements: [
            { type: CashMovementType.PAY_IN, amountCents: 2000 },
            { type: CashMovementType.PAY_OUT, amountCents: 500 },
          ],
        }),
        update: vi.fn().mockResolvedValue(updatedShift),
      },
    };
    const prisma = {
      $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) =>
        fn(tx),
      ),
    } as unknown as PrismaService;

    const service = new ShiftsService(prisma);
    const result = await service.closeShift(
      'shift-1',
      { countedCashCents: 11800, notes: 'Over by $3' },
      cashierUser,
    );

    expect(tx.shift.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'shift-1' },
        data: expect.objectContaining({
          status: ShiftStatus.CLOSED,
          expectedCashCents: 11500,
          countedCashCents: 11800,
          varianceCents: 300,
          notes: 'Over by $3',
        }),
      }),
    );
    expect(result.summary.expectedCashCents).toBe(11500);
    expect(result.summary.varianceCents).toBe(300);
  });
});
