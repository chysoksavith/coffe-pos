import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import {
  OrderStatus,
  OrderType,
  PaymentMethod,
  ShiftStatus,
} from '../../generated/prisma/client.js';
import { OrdersService } from './orders.service.js';

function makeActor(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    id: 'user-1',
    email: 'cashier@coffepos.local',
    name: 'Cashier',
    phone: null,
    avatarUrl: null,
    isActive: true,
    role: { id: 'role-1', name: 'cashier', label: 'Cashier' },
    permissions: ['order:read', 'order:create'],
    branches: [
      {
        id: 'branch-1',
        code: 'HQ-01',
        name: 'Main Branch',
        isDefault: true,
        isActive: true,
      },
    ],
    ...overrides,
  };
}

describe('OrdersService', () => {
  it('rejects order creation when cashier has no open shift', async () => {
    const tx = {
      branch: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'branch-1',
          code: 'HQ-01',
          isActive: true,
          exchangeRateKhr: 4100,
          taxRateBps: 0,
        }),
      },
      shift: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
    };
    const prisma = {
      $transaction: vi.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
    };
    const service = new OrdersService(prisma as never);

    await expect(
      service.createOrder(
        {
          branchId: 'branch-1',
          orderType: OrderType.DINE_IN,
          items: [{ productId: 'prod-1', quantity: 1 }],
          payment: { method: PaymentMethod.CASH, tenderedUsdCents: 500 },
        },
        makeActor(),
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('computes server-side totals and cash change inside a transaction with branch row lock', async () => {
    const createdOrder = {
      id: 'order-1',
      orderNumber: 'ORD-0001',
      branchId: 'branch-1',
      shiftId: 'shift-1',
      totalCents: 450,
      payments: [{ method: PaymentMethod.CASH, changeCents: 50 }],
    };

    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: 'branch-1' }]),
      branch: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'branch-1',
          code: 'HQ-01',
          isActive: true,
          exchangeRateKhr: 4100,
          taxRateBps: 0,
        }),
      },
      shift: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'shift-1',
          status: ShiftStatus.OPEN,
        }),
      },
      customer: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'cust-walkin',
          name: 'Walk-In Customer',
        }),
      },
      product: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'prod-1',
            nameEn: 'Iced Latte',
            nameKm: null,
            basePriceCents: 350,
            variants: [
              {
                id: 'var-lg',
                nameEn: 'Large',
                nameKm: null,
                priceDeltaCents: 50,
                isDefault: false,
              },
            ],
            branchProducts: [],
            modifierGroups: [
              {
                group: {
                  id: 'grp-1',
                  nameEn: 'Toppings',
                  isActive: true,
                  isRequired: false,
                  minSelect: 0,
                  maxSelect: 2,
                  options: [
                    {
                      id: 'opt-oat',
                      nameEn: 'Oat Milk',
                      nameKm: null,
                      priceDeltaCents: 50,
                    },
                  ],
                },
              },
            ],
          },
        ]),
      },
      order: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue(createdOrder),
      },
    };
    const prisma = {
      $transaction: vi.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
    };
    const service = new OrdersService(prisma as never);

    const res = await service.createOrder(
      {
        branchId: 'branch-1',
        orderType: OrderType.TAKEAWAY,
        items: [
          {
            productId: 'prod-1',
            variantId: 'var-lg',
            modifierOptionIds: ['opt-oat'],
            quantity: 1,
          },
        ],
        payment: { method: PaymentMethod.CASH, tenderedUsdCents: 500 },
      },
      makeActor(),
    );

    expect(res).toEqual(createdOrder);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.order.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          orderNumber: 'ORD-0001',
          subtotalCents: 450,
          taxCents: 0,
          totalCents: 450,
          payments: {
            create: expect.objectContaining({
              amountCents: 450,
              changeCents: 50,
            }),
          },
        }),
      }),
    );
  });

  it('enforces branch isolation on getOrderById', async () => {
    const prisma = {
      order: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'order-99',
          branchId: 'branch-2',
        }),
      },
    };
    const service = new OrdersService(prisma as never);

    await expect(service.getOrderById('order-99', makeActor())).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('rejects voiding an order that is not COMPLETED (atomic guard)', async () => {
    const tx = {
      order: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'order-1',
          branchId: 'branch-1',
          status: OrderStatus.VOIDED,
          orderNumber: 'ORD-0001',
        }),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
    };
    const prisma = {
      $transaction: vi.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
    };
    const service = new OrdersService(prisma as never);

    await expect(
      service.voidOrRefundOrder(
        'order-1',
        { reason: 'Duplicate' },
        makeActor(),
        'VOIDED',
      ),
    ).rejects.toThrow(BadRequestException);
    expect(tx.order.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'order-1', status: OrderStatus.COMPLETED },
      }),
    );
  });

  it('aggregates dashboard KPIs and dailyTrend using Asia/Phnom_Penh date keys', async () => {
    const nowShifted = new Date(Date.now() + 7 * 60 * 60 * 1000);
    const todayKey = `${nowShifted.getUTCFullYear()}-${String(nowShifted.getUTCMonth() + 1).padStart(2, '0')}-${String(nowShifted.getUTCDate()).padStart(2, '0')}`;

    const prisma = {
      $queryRaw: vi
        .fn()
        .mockResolvedValueOnce([
          {
            date: todayKey,
            revenueCents: 500,
            ordersCount: 1,
            voidedCount: 0,
          },
        ])
        .mockResolvedValueOnce([
          {
            productId: 'prod-1',
            productNameEn: 'Iced Latte',
            productNameKm: null,
            quantity: 2,
            revenueCents: 500,
          },
        ])
        .mockResolvedValueOnce([
          {
            categoryId: 'cat-1',
            nameEn: 'Coffee',
            nameKm: null,
            quantity: 2,
            revenueCents: 500,
          },
        ])
        .mockResolvedValueOnce([
          {
            method: 'CASH',
            amountCents: 500,
            count: 1,
          },
        ]),
      order: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      shift: {
        count: vi.fn().mockResolvedValue(1),
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'shift-1',
            openedAt: new Date(),
            openingCashCents: 5000,
            branch: { id: 'branch-1', code: 'PP-01', name: 'Main Branch' },
            cashier: { id: 'cashier-1', name: 'Cashier' },
            orders: [{ totalCents: 500 }],
          },
        ]),
      },
      customer: { count: vi.fn().mockResolvedValue(3) },
    };
    const service = new OrdersService(prisma as never);

    const summary = await service.getDashboardSummary(
      { branchId: 'branch-1', days: 7 },
      makeActor(),
    );

    expect(summary.kpis.todayRevenueCents).toBe(500);
    expect(summary.kpis.periodRevenueCents).toBe(500);
    expect(summary.dailyTrend).toHaveLength(7);
    expect(summary.dailyTrend[6]?.date).toBe(todayKey);
    expect(summary.dailyTrend[6]?.revenueCents).toBe(500);
    expect(summary.dailyTrend[6]?.ordersCount).toBe(1);
    expect(summary.topProducts).toHaveLength(1);
    expect(summary.categoryBreakdown).toHaveLength(1);
    expect(summary.todayPaymentBreakdown).toHaveLength(3);
    expect(summary.openShifts).toHaveLength(1);
    expect(summary.openShifts[0]?.salesCents).toBe(500);
  });
});
