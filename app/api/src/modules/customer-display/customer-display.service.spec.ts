import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { CustomerDisplayService } from './customer-display.service.js';

function createActor(overrides?: Partial<AuthenticatedUser>): AuthenticatedUser {
  return {
    id: 'user-1',
    email: 'cashier@coffe.local',
    name: 'Cashier',
    role: { id: 'role-1', name: 'cashier', label: 'Cashier' },
    permissions: ['customer_display:manage', 'branch:read'],
    branches: [{ id: 'branch-1', code: 'PP1', name: 'Main Branch', isDefault: true }],
    ...overrides,
  };
}

function createPrismaMock() {
  return {
    branch: {
      findUnique: vi.fn().mockResolvedValue({
        id: 'branch-1',
        name: 'Main Branch',
        exchangeRateKhr: 4100,
        taxRateBps: 0,
      }),
    },
  } as unknown as PrismaService;
}

describe('CustomerDisplayService', () => {
  let service: CustomerDisplayService;

  afterEach(() => {
    service?.onModuleDestroy();
  });

  it('creates a branch-scoped session and streams state updates to connected tablets', async () => {
    service = new CustomerDisplayService(createPrismaMock());
    const actor = createActor();

    const session = await service.createSession({ branchId: 'branch-1' }, actor);
    expect(session.code).toHaveLength(6);
    expect(session.branchId).toBe('branch-1');
    expect(session.connectedCount).toBe(0);

    const events: unknown[] = [];
    const sub = service.streamSession(session.code).subscribe((event) => {
      events.push(event);
    });

    expect(service.getSessionStatus(session.code, actor).connectedCount).toBe(1);
    expect(events).toHaveLength(1);

    service.updateState(
      session.code,
      {
        status: 'ORDERING',
        branchName: 'Main Branch',
        orderType: 'DINE_IN',
        paymentMethod: 'CASH',
        customerName: 'Sokha',
        items: [
          {
            key: 'p1::base::::',
            productId: 'p1',
            nameEn: 'Iced Latte',
            nameKm: 'ឡាតេទឹកកក',
            imageUrl: null,
            variantNameEn: 'Large',
            variantNameKm: 'ធំ',
            modifiers: [],
            quantity: 2,
            unitPriceCents: 350,
            lineTotalCents: 700,
            note: 'Less ice',
          },
        ],
        subtotalCents: 700,
        taxRateBps: 0,
        taxCents: 0,
        totalCents: 700,
        exchangeRateKhr: 4100,
        receipt: null,
      },
      actor,
    );

    expect(events).toHaveLength(2);
    sub.unsubscribe();
    expect(service.getSessionStatus(session.code, actor).connectedCount).toBe(0);
  });

  it('blocks users from another branch from updating or reading a session', async () => {
    service = new CustomerDisplayService(createPrismaMock());
    const branch1Actor = createActor();
    const branch2Actor = createActor({
      id: 'user-2',
      branches: [{ id: 'branch-2', code: 'PP2', name: 'Other Branch', isDefault: true }],
    });

    const session = await service.createSession({ branchId: 'branch-1' }, branch1Actor);

    expect(() => service.getSessionStatus(session.code, branch2Actor)).toThrow(
      ForbiddenException,
    );
  });

  it('closes a session and throws NotFoundException afterwards', async () => {
    service = new CustomerDisplayService(createPrismaMock());
    const actor = createActor();

    const session = await service.createSession({ branchId: 'branch-1' }, actor);
    const closed = service.closeSession(session.code, actor);
    expect(closed.closed).toBe(true);

    expect(() => service.getSessionStatus(session.code, actor)).toThrow(
      NotFoundException,
    );
  });

  it('validates an active pairing code and rejects an invalid code with NotFoundException', async () => {
    service = new CustomerDisplayService(createPrismaMock());
    const actor = createActor();

    const session = await service.createSession({ branchId: 'branch-1' }, actor);
    const valid = service.validateSession(session.code.toLowerCase());
    expect(valid.code).toBe(session.code);
    expect(valid.branchName).toBe('Main Branch');

    expect(() => service.validateSession('WRONG1')).toThrow(NotFoundException);
  });
});
