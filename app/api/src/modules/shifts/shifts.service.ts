import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ActivityLogsService } from '../activity-logs/activity-logs.service.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import {
  assertBranchAccess,
  buildBranchScopedWhere,
  resolveWriteBranchId,
} from '../../common/utils/branch-access.js';
import {
  CashMovementType,
  ShiftStatus,
  type Prisma,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { CloseShiftDto } from './dto/close-shift.dto.js';
import type { CreateCashMovementDto } from './dto/create-cash-movement.dto.js';
import type { CurrentShiftQueryDto } from './dto/current-shift-query.dto.js';
import type { ListShiftsQueryDto } from './dto/list-shifts-query.dto.js';
import type { OpenShiftDto } from './dto/open-shift.dto.js';

export interface ShiftCashSummary {
  openingCashCents: number;
  cashSalesCents: number;
  cashRefundsCents: number;
  payInCents: number;
  payOutCents: number;
  netCashMovementsCents: number;
  expectedCashCents: number;
  countedCashCents: number | null;
  varianceCents: number | null;
}

export interface ZReportAggregateSummary {
  totalShifts: number;
  openShifts: number;
  closedShifts: number;
  totalOpeningCashCents: number;
  totalCashSalesCents: number;
  totalCashRefundsCents: number;
  totalPayInCents: number;
  totalPayOutCents: number;
  totalExpectedCashCents: number;
  totalCountedCashCents: number;
  totalVarianceCents: number;
}

const SHIFT_INCLUDE = {
  branch: {
    select: {
      id: true,
      code: true,
      name: true,
      currency: true,
      exchangeRateKhr: true,
    },
  },
  cashier: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
  cashMovements: {
    orderBy: { createdAt: 'desc' as const },
    include: {
      createdBy: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  },
} as const;

type ShiftWithRelations = Prisma.ShiftGetPayload<{
  include: typeof SHIFT_INCLUDE;
}>;

/** Computes cash drawer expected balance and variance using integer cents only. */
export function computeShiftCashSummary(input: {
  openingCashCents: number;
  cashMovements: ReadonlyArray<{ type: CashMovementType; amountCents: number }>;
  cashSalesCents?: number;
  cashRefundsCents?: number;
  countedCashCents?: number | null;
}): ShiftCashSummary {
  const cashSalesCents = input.cashSalesCents ?? 0;
  const cashRefundsCents = input.cashRefundsCents ?? 0;

  let payInCents = 0;
  let payOutCents = 0;

  for (const movement of input.cashMovements) {
    if (movement.type === CashMovementType.PAY_IN) {
      payInCents += movement.amountCents;
    } else if (movement.type === CashMovementType.PAY_OUT) {
      payOutCents += movement.amountCents;
    }
  }

  const netCashMovementsCents = payInCents - payOutCents;
  const expectedCashCents =
    input.openingCashCents +
    cashSalesCents -
    cashRefundsCents +
    netCashMovementsCents;

  const countedCashCents = input.countedCashCents ?? null;
  const varianceCents =
    countedCashCents !== null ? countedCashCents - expectedCashCents : null;

  return {
    openingCashCents: input.openingCashCents,
    cashSalesCents,
    cashRefundsCents,
    payInCents,
    payOutCents,
    netCashMovementsCents,
    expectedCashCents,
    countedCashCents,
    varianceCents,
  };
}

/** Attaches computed Z-report cash drawer totals to a Prisma Shift record. */
function serializeShift(
  shift: ShiftWithRelations,
  cashTotals?: { cashSalesCents: number; cashRefundsCents: number },
) {
  const summary = computeShiftCashSummary({
    openingCashCents: shift.openingCashCents,
    cashMovements: shift.cashMovements,
    cashSalesCents: cashTotals?.cashSalesCents ?? 0,
    cashRefundsCents: cashTotals?.cashRefundsCents ?? 0,
    countedCashCents: shift.countedCashCents,
  });

  return {
    ...shift,
    summary,
  };
}

@Injectable()
export class ShiftsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly activityLogsService?: ActivityLogsService,
  ) {}

  /** Returns the active open shift for the current cashier and branch, or null. */
  async getCurrentShift(query: CurrentShiftQueryDto, actor: AuthenticatedUser) {
    const branchId = resolveWriteBranchId(actor, query.branchId);

    const shift = await this.prisma.shift.findFirst({
      where: {
        branchId,
        cashierId: actor.id,
        status: ShiftStatus.OPEN,
      },
      include: SHIFT_INCLUDE,
      orderBy: { openedAt: 'desc' },
    });

    return shift ? serializeShift(shift) : null;
  }

  /** Opens a new cash drawer shift, enforcing at most one open shift per cashier and branch. */
  async openShift(dto: OpenShiftDto, actor: AuthenticatedUser) {
    const branchId = resolveWriteBranchId(actor, dto.branchId);

    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: { id: true, isActive: true },
    });

    if (!branch) {
      throw new NotFoundException('Branch not found');
    }

    if (!branch.isActive) {
      throw new BadRequestException('Cannot open a shift in an inactive branch');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const existingOpen = await tx.shift.findFirst({
        where: {
          branchId,
          cashierId: actor.id,
          status: ShiftStatus.OPEN,
        },
        select: { id: true },
      });

      if (existingOpen) {
        throw new ConflictException(
          'You already have an open shift in this branch',
        );
      }

      return tx.shift.create({
        data: {
          branchId,
          cashierId: actor.id,
          openingCashCents: dto.openingCashCents,
          notes: dto.notes?.trim() || null,
          status: ShiftStatus.OPEN,
        },
        include: SHIFT_INCLUDE,
      });
    });

    void this.activityLogsService?.record({
      userId: actor.id,
      action: 'SHIFT_OPENED',
      targetType: 'Shift',
      targetId: created.id,
      summary: `Opened shift at ${created.branch.code} with $${(created.openingCashCents / 100).toFixed(2)}`,
      metadata: { branchId: created.branchId, openingCashCents: created.openingCashCents },
    });

    return serializeShift(created);
  }

  /** Records a petty cash pay-in or pay-out movement on an open shift. */
  async addCashMovement(
    shiftId: string,
    dto: CreateCashMovementDto,
    actor: AuthenticatedUser,
  ) {
    const result = await this.prisma.$transaction(async (tx) => {
      const shift = await tx.shift.findUnique({
        where: { id: shiftId },
        select: {
          id: true,
          branchId: true,
          status: true,
        },
      });

      if (!shift) {
        throw new NotFoundException('Shift not found');
      }

      assertBranchAccess(actor, shift.branchId);

      if (shift.status !== ShiftStatus.OPEN) {
        throw new BadRequestException(
          'Cannot record cash movement on a closed shift',
        );
      }

      const movement = await tx.cashMovement.create({
        data: {
          shiftId: shift.id,
          type: dto.type,
          amountCents: dto.amountCents,
          reason: dto.reason.trim(),
          createdById: actor.id,
        },
        include: {
          createdBy: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      const updatedShift = await tx.shift.findUniqueOrThrow({
        where: { id: shift.id },
        include: SHIFT_INCLUDE,
      });

      return {
        movement,
        shift: serializeShift(updatedShift),
      };
    });

    void this.activityLogsService?.record({
      userId: actor.id,
      action: 'SHIFT_CASH_MOVEMENT',
      targetType: 'CashMovement',
      targetId: result.movement.id,
      summary: `Recorded ${result.movement.type} $${(result.movement.amountCents / 100).toFixed(2)} at ${result.shift.branch.code} (${result.movement.reason})`,
      metadata: {
        shiftId: result.shift.id,
        branchId: result.shift.branchId,
        type: result.movement.type,
        amountCents: result.movement.amountCents,
        reason: result.movement.reason,
      },
    });

    return result;
  }

  /** Reconciles and closes an open shift atomically inside a transaction. */
  async closeShift(
    shiftId: string,
    dto: CloseShiftDto,
    actor: AuthenticatedUser,
  ) {
    const closed = await this.prisma.$transaction(async (tx) => {
      const shift = await tx.shift.findUnique({
        where: { id: shiftId },
        include: {
          cashMovements: {
            select: {
              type: true,
              amountCents: true,
            },
          },
        },
      });

      if (!shift) {
        throw new NotFoundException('Shift not found');
      }

      assertBranchAccess(actor, shift.branchId);

      if (shift.status !== ShiftStatus.OPEN) {
        throw new ConflictException('Shift is already closed');
      }

      const cashPayments = tx.payment
        ? await tx.payment.findMany({
            where: {
              shiftId: shift.id,
              method: 'CASH',
              status: { in: ['PAID', 'REFUNDED'] },
            },
            select: { status: true, amountCents: true },
          })
        : [];

      let cashSalesCents = 0;
      let cashRefundsCents = 0;
      for (const p of cashPayments) {
        if (p.status === 'PAID') cashSalesCents += p.amountCents;
        else if (p.status === 'REFUNDED') cashRefundsCents += p.amountCents;
      }

      const summary = computeShiftCashSummary({
        openingCashCents: shift.openingCashCents,
        cashMovements: shift.cashMovements,
        cashSalesCents,
        cashRefundsCents,
        countedCashCents: dto.countedCashCents,
      });

      const nextNotes =
        dto.notes !== undefined ? dto.notes.trim() || null : shift.notes;

      return tx.shift.update({
        where: { id: shift.id },
        data: {
          status: ShiftStatus.CLOSED,
          closedAt: new Date(),
          expectedCashCents: summary.expectedCashCents,
          countedCashCents: dto.countedCashCents,
          varianceCents: summary.varianceCents,
          notes: nextNotes,
        },
        include: SHIFT_INCLUDE,
      });
    });

    void this.activityLogsService?.record({
      userId: actor.id,
      action: 'SHIFT_CLOSED',
      targetType: 'Shift',
      targetId: closed.id,
      summary: `Closed shift at ${closed.branch.code} (counted $${((closed.countedCashCents ?? 0) / 100).toFixed(2)}, variance $${((closed.varianceCents ?? 0) / 100).toFixed(2)})`,
      metadata: {
        branchId: closed.branchId,
        countedCashCents: closed.countedCashCents,
        expectedCashCents: closed.expectedCashCents,
        varianceCents: closed.varianceCents,
      },
    });

    return serializeShift(closed);
  }

  /** Lists paginated shift history with branch scoping and Z-report aggregate totals. */
  async listShifts(query: ListShiftsQueryDto, actor: AuthenticatedUser) {
    const branchWhere = buildBranchScopedWhere(actor, query.branchId);
    const openedAtFilter: Prisma.DateTimeFilter = {};

    if (query.from) {
      openedAtFilter.gte = new Date(query.from);
    }
    if (query.to) {
      openedAtFilter.lte = new Date(query.to);
    }

    const where: Prisma.ShiftWhereInput = {
      ...branchWhere,
      ...(query.cashierId ? { cashierId: query.cashierId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.from || query.to ? { openedAt: openedAtFilter } : {}),
    };

    const [rows, total, aggregateRows] = await Promise.all([
      this.prisma.shift.findMany({
        where,
        include: SHIFT_INCLUDE,
        orderBy: [{ status: 'asc' }, { openedAt: 'desc' }],
        skip: query.skip,
        take: query.limit,
      }),
      this.prisma.shift.count({ where }),
      this.prisma.shift.findMany({
        where,
        select: {
          status: true,
          openingCashCents: true,
          countedCashCents: true,
          cashMovements: {
            select: {
              type: true,
              amountCents: true,
            },
          },
        },
      }),
    ]);

    const zReportSummary: ZReportAggregateSummary = {
      totalShifts: total,
      openShifts: 0,
      closedShifts: 0,
      totalOpeningCashCents: 0,
      totalCashSalesCents: 0,
      totalCashRefundsCents: 0,
      totalPayInCents: 0,
      totalPayOutCents: 0,
      totalExpectedCashCents: 0,
      totalCountedCashCents: 0,
      totalVarianceCents: 0,
    };

    for (const row of aggregateRows) {
      const summary = computeShiftCashSummary({
        openingCashCents: row.openingCashCents,
        cashMovements: row.cashMovements,
        countedCashCents: row.countedCashCents,
      });

      if (row.status === ShiftStatus.OPEN) {
        zReportSummary.openShifts += 1;
      } else {
        zReportSummary.closedShifts += 1;
      }

      zReportSummary.totalOpeningCashCents += summary.openingCashCents;
      zReportSummary.totalCashSalesCents += summary.cashSalesCents;
      zReportSummary.totalCashRefundsCents += summary.cashRefundsCents;
      zReportSummary.totalPayInCents += summary.payInCents;
      zReportSummary.totalPayOutCents += summary.payOutCents;
      zReportSummary.totalExpectedCashCents += summary.expectedCashCents;

      if (summary.countedCashCents !== null) {
        zReportSummary.totalCountedCashCents += summary.countedCashCents;
      }
      if (summary.varianceCents !== null) {
        zReportSummary.totalVarianceCents += summary.varianceCents;
      }
    }

    return {
      items: rows.map((row) => serializeShift(row)),
      total,
      page: query.page,
      limit: query.limit,
      zReportSummary,
    };
  }
}
