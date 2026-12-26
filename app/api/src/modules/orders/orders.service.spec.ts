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

  it('computes server-side totals, tax, and cash change inside a transaction', async () => {
    const createdOrder = {
      id: 'order-1',
      orderNumber: 'ORD-0001',
      branchId: 'branch-1',
      shiftId: 'shift-1',
      totalCents: 495,
      payments: [{ method: PaymentMethod.CASH, changeCents: 5 }],
    };

    const tx = {
      branch: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'branch-1',
          code: 'HQ-01',
          isActive: true,
          exchangeRateKhr: 4100,
          taxRateBps: 1000, // 10%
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
    expect(tx.order.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          orderNumber: 'ORD-0001',
          subtotalCents: 450,
          taxCents: 45,
          totalCents: 495,
          payments: {
            create: expect.objectContaining({
              amountCents: 495,
              changeCents: 5,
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

  it('rejects voiding an order that is not COMPLETED', async () => {
    const tx = {
      order: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'order-1',
          branchId: 'branch-1',
          status: OrderStatus.VOIDED,
          orderNumber: 'ORD-0001',
        }),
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
  });
});
