import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { ReportsService } from './reports.service.js';

function makeActor(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    id: 'user-1',
    email: 'manager@coffepos.local',
    name: 'Branch Manager',
    phone: null,
    avatarUrl: null,
    isActive: true,
    role: { id: 'role-1', name: 'branch-manager', label: 'Branch Manager' },
    permissions: ['report:read', 'branch:read'],
    branches: [{ id: 'branch-1', code: 'PP-01', name: 'Main Branch', isDefault: true }],
    ...overrides,
  };
}

describe('ReportsService', () => {
  let service: ReportsService;
  let prisma: {
    branch: { findUnique: ReturnType<typeof vi.fn> };
    order: { findMany: ReturnType<typeof vi.fn> };
    $queryRaw: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    prisma = {
      branch: {
        findUnique: vi.fn().mockResolvedValue({ timezone: 'Asia/Phnom_Penh' }),
      },
      order: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      $queryRaw: vi.fn(),
    };
    service = new ReportsService(prisma as unknown as PrismaService);
  });

  it('rejects access when manager requests an unassigned branch', async () => {
    const actor = makeActor();
    await expect(
      service.getSummary(
        { startDate: '2026-12-20', endDate: '2026-12-26', branchId: 'branch-other' },
        actor,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects invalid date range where startDate is after endDate', async () => {
    const actor = makeActor();
    await expect(
      service.getSummary(
        { startDate: '2026-12-26', endDate: '2026-12-20', branchId: 'branch-1' },
        actor,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('computes KPIs, average ticket, payment percentages, and fills missing daily buckets', async () => {
    const actor = makeActor();
    prisma.$queryRaw
      .mockResolvedValueOnce([
        {
          revenueCents: 1500,
          subtotalCents: 1500,
          taxCents: 0,
          orderCount: 3,
          voidedCount: 1,
          voidedCents: 400,
          refundedCount: 0,
          refundedCents: 0,
        },
      ])
      .mockResolvedValueOnce([
        { date: '2026-12-24', revenueCents: 1000, orderCount: 2, voidedCount: 1 },
        { date: '2026-12-26', revenueCents: 500, orderCount: 1, voidedCount: 0 },
      ])
      .mockResolvedValueOnce([
        { method: 'CASH', amountCents: 900, count: 2 },
        { method: 'KHQR', amountCents: 600, count: 1 },
      ]);

    const result = await service.getSummary(
      { startDate: '2026-12-24', endDate: '2026-12-26', branchId: 'branch-1' },
      actor,
    );

    expect(result.range.timezone).toBe('Asia/Phnom_Penh');
    expect(result.kpis.revenueCents).toBe(1500);
    expect(result.kpis.orderCount).toBe(3);
    expect(result.kpis.averageTicketCents).toBe(500);
    expect(result.kpis.voidedCount).toBe(1);
    expect(result.dailyTrend).toEqual([
      { date: '2026-12-24', revenueCents: 1000, orderCount: 2, voidedCount: 1 },
      { date: '2026-12-25', revenueCents: 0, orderCount: 0, voidedCount: 0 },
      { date: '2026-12-26', revenueCents: 500, orderCount: 1, voidedCount: 0 },
    ]);
    expect(result.paymentBreakdown).toEqual([
      { method: 'CASH', amountCents: 900, count: 2, percentage: 60 },
      { method: 'KHQR', amountCents: 600, count: 1, percentage: 40 },
      { method: 'CARD', amountCents: 0, count: 0, percentage: 0 },
    ]);
  });

  it('computes branch comparison shares across all branches', async () => {
    prisma.$queryRaw.mockResolvedValueOnce([
      {
        branchId: 'b1',
        branchCode: 'PP-01',
        branchName: 'BKK1',
        isActive: true,
        exchangeRateKhr: 4100,
        revenueCents: 3000,
        taxCents: 0,
        orderCount: 6,
        voidedCount: 0,
        refundedCount: 0,
      },
      {
        branchId: 'b2',
        branchCode: 'PP-02',
        branchName: 'Toul Kork',
        isActive: true,
        exchangeRateKhr: 4100,
        revenueCents: 1000,
        taxCents: 0,
        orderCount: 2,
        voidedCount: 1,
        refundedCount: 0,
      },
    ]);

    const result = await service.getBranchComparison({
      startDate: '2026-12-20',
      endDate: '2026-12-26',
    });

    expect(result.totals).toEqual({ revenueCents: 4000, orderCount: 8 });
    expect(result.branches[0]?.revenueSharePct).toBe(75);
    expect(result.branches[1]?.revenueSharePct).toBe(25);
    expect(result.branches[0]?.averageTicketCents).toBe(500);
  });

  it('exports CSV with escaped values and formula neutralization', async () => {
    const actor = makeActor();
    prisma.order.findMany.mockResolvedValueOnce([
      {
        orderNumber: 'ORD-0001',
        createdAt: new Date('2026-12-26T02:00:00Z'),
        orderType: 'DINE_IN',
        status: 'COMPLETED',
        subtotalCents: 350,
        taxCents: 0,
        totalCents: 350,
        exchangeRateKhr: 4100,
        customerName: '=HYPERLINK("bad")',
        branch: { code: 'PP-01', name: 'Main, Branch' },
        cashier: { name: 'Sokha' },
        payments: [{ method: 'KHQR', amountCents: 350, status: 'PAID' }],
      },
    ]);

    const result = await service.exportOrdersCsv(
      { startDate: '2026-12-26', endDate: '2026-12-26', branchId: 'branch-1' },
      actor,
    );

    expect(result.filename).toBe('sales-report-2026-12-26_to_2026-12-26.csv');
    const lines = result.csv.split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('ORD-0001');
    expect(lines[1]).toContain('"Main, Branch"');
    expect(lines[1]).toContain('"\'=HYPERLINK(""bad"")"');
    expect(lines[1]).toContain('3.50');
    expect(lines[1]).toContain('14350');
  });
});
