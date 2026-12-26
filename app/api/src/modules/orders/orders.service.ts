import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import {
  assertBranchAccess,
  buildBranchScopedWhere,
  resolveWriteBranchId,
} from '../../common/utils/branch-access.js';
import {
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentStatus,
  ShiftStatus,
  type Prisma,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ActivityLogsService } from '../activity-logs/activity-logs.service.js';
import type { CreateOrderDto } from './dto/create-order.dto.js';
import type { ListOrdersQueryDto } from './dto/list-orders-query.dto.js';
import type { VoidOrderDto } from './dto/void-order.dto.js';

const ORDER_INCLUDE = {
  branch: {
    select: {
      id: true,
      code: true,
      name: true,
      currency: true,
      exchangeRateKhr: true,
      taxRateBps: true,
      receiptHeader: true,
      receiptFooter: true,
    },
  },
  cashier: {
    select: { id: true, name: true, email: true },
  },
  voidedBy: {
    select: { id: true, name: true, email: true },
  },
  customer: {
    select: { id: true, code: true, name: true, phone: true, isWalkIn: true },
  },
  items: {
    include: {
      modifiers: true,
    },
  },
  payments: {
    orderBy: { createdAt: 'asc' as const },
  },
} satisfies Prisma.OrderInclude;

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly activityLogsService?: ActivityLogsService,
  ) {}

  /** Formats the next per-branch sequential order number (e.g. ORD-0001). */
  private async nextOrderNumber(
    tx: Prisma.TransactionClient,
    branchId: string,
  ): Promise<string> {
    const last = await tx.order.findFirst({
      where: { branchId },
      orderBy: { createdAt: 'desc' },
      select: { orderNumber: true },
    });
    const match = last?.orderNumber.match(/(\d+)$/);
    const nextSeq = match ? Number.parseInt(match[1] ?? '0', 10) + 1 : 1;
    return `ORD-${String(nextSeq).padStart(4, '0')}`;
  }

  /** Creates a branch-scoped POS order inside a transaction with server-side price and payment validation. */
  async createOrder(dto: CreateOrderDto, actor: AuthenticatedUser) {
    const branchId = resolveWriteBranchId(actor, dto.branchId);

    const created = await this.prisma.$transaction(async (tx) => {
      const branch = await tx.branch.findUnique({
        where: { id: branchId },
        select: {
          id: true,
          code: true,
          isActive: true,
          exchangeRateKhr: true,
          taxRateBps: true,
        },
      });
      if (!branch) {
        throw new NotFoundException('Branch not found');
      }
      if (!branch.isActive) {
        throw new BadRequestException('Cannot create orders for an inactive branch');
      }

      const activeShift = await tx.shift.findFirst({
        where: {
          branchId,
          cashierId: actor.id,
          status: ShiftStatus.OPEN,
        },
        select: { id: true },
      });
      if (!activeShift) {
        throw new BadRequestException(
          'Open a cash drawer shift before creating orders',
        );
      }

      let customerId: string | null = null;
      let customerName: string | null = null;
      if (dto.customerId) {
        const customer = await tx.customer.findUnique({
          where: { id: dto.customerId },
          select: { id: true, name: true, isActive: true },
        });
        if (!customer || !customer.isActive) {
          throw new BadRequestException('Selected customer is invalid or inactive');
        }
        customerId = customer.id;
        customerName = customer.name;
      } else {
        const walkIn = await tx.customer.findFirst({
          where: { isWalkIn: true, isActive: true },
          select: { id: true, name: true },
        });
        customerId = walkIn?.id ?? null;
        customerName = walkIn?.name ?? 'Walk-In Customer';
      }

      const productIds = Array.from(new Set(dto.items.map((i) => i.productId)));
      const products = await tx.product.findMany({
        where: { id: { in: productIds }, isActive: true },
        include: {
          variants: true,
          branchProducts: { where: { branchId } },
          modifierGroups: {
            include: {
              group: {
                include: {
                  options: { where: { isActive: true } },
                },
              },
            },
          },
        },
      });
      const productMap = new Map(products.map((p) => [p.id, p]));

      let subtotalCents = 0;
      const preparedItems: Array<{
        productId: string;
        variantId: string | null;
        productNameEn: string;
        productNameKm: string | null;
        variantNameEn: string | null;
        variantNameKm: string | null;
        unitPriceCents: number;
        modifierTotalCents: number;
        quantity: number;
        lineTotalCents: number;
        note: string | null;
        modifiers: Array<{
          modifierOptionId: string;
          nameEn: string;
          nameKm: string | null;
          priceDeltaCents: number;
        }>;
      }> = [];

      for (const itemDto of dto.items) {
        const product = productMap.get(itemDto.productId);
        if (!product) {
          throw new BadRequestException('One or more products are unavailable');
        }
        const branchOverride = product.branchProducts[0];
        if (branchOverride && (!branchOverride.isAvailable || branchOverride.outOfStock)) {
          throw new BadRequestException(
            `Product "${product.nameEn}" is unavailable or out of stock in this branch`,
          );
        }

        const basePriceCents =
          branchOverride?.priceCentsOverride ?? product.basePriceCents;

        let selectedVariant: (typeof product.variants)[number] | null = null;
        if (itemDto.variantId) {
          selectedVariant =
            product.variants.find((v) => v.id === itemDto.variantId) ?? null;
          if (!selectedVariant) {
            throw new BadRequestException(
              `Invalid variant selected for "${product.nameEn}"`,
            );
          }
        } else if (product.variants.length > 0) {
          selectedVariant =
            product.variants.find((v) => v.isDefault) ?? product.variants[0] ?? null;
        }

        const unitPriceCents =
          basePriceCents + (selectedVariant?.priceDeltaCents ?? 0);

        const requestedOptionIds = new Set(itemDto.modifierOptionIds ?? []);
        const optionById = new Map<
          string,
          {
            id: string;
            groupId: string;
            nameEn: string;
            nameKm: string | null;
            priceDeltaCents: number;
          }
        >();

        for (const pmg of product.modifierGroups) {
          const group = pmg.group;
          if (!group.isActive) continue;
          let selectedInGroup = 0;
          for (const opt of group.options) {
            optionById.set(opt.id, {
              id: opt.id,
              groupId: group.id,
              nameEn: opt.nameEn,
              nameKm: opt.nameKm,
              priceDeltaCents: opt.priceDeltaCents,
            });
            if (requestedOptionIds.has(opt.id)) {
              selectedInGroup += 1;
            }
          }
          const minReq = group.isRequired ? Math.max(1, group.minSelect) : group.minSelect;
          if (selectedInGroup < minReq) {
            throw new BadRequestException(
              `Modifier group "${group.nameEn}" requires at least ${minReq} option(s)`,
            );
          }
          if (group.maxSelect > 0 && selectedInGroup > group.maxSelect) {
            throw new BadRequestException(
              `Modifier group "${group.nameEn}" allows at most ${group.maxSelect} option(s)`,
            );
          }
        }

        const modifiers: Array<{
          modifierOptionId: string;
          nameEn: string;
          nameKm: string | null;
          priceDeltaCents: number;
        }> = [];
        let modifierTotalCents = 0;

        for (const optionId of requestedOptionIds) {
          const opt = optionById.get(optionId);
          if (!opt) {
            throw new BadRequestException(
              `Invalid modifier option selected for "${product.nameEn}"`,
            );
          }
          modifierTotalCents += opt.priceDeltaCents;
          modifiers.push({
            modifierOptionId: opt.id,
            nameEn: opt.nameEn,
            nameKm: opt.nameKm,
            priceDeltaCents: opt.priceDeltaCents,
          });
        }

        const lineTotalCents = (unitPriceCents + modifierTotalCents) * itemDto.quantity;
        subtotalCents += lineTotalCents;

        preparedItems.push({
          productId: product.id,
          variantId: selectedVariant?.id ?? null,
          productNameEn: product.nameEn,
          productNameKm: product.nameKm,
          variantNameEn: selectedVariant?.nameEn ?? null,
          variantNameKm: selectedVariant?.nameKm ?? null,
          unitPriceCents,
          modifierTotalCents,
          quantity: itemDto.quantity,
          lineTotalCents,
          note: itemDto.note?.trim() || null,
          modifiers,
        });
      }

      const taxCents = Math.round((subtotalCents * branch.taxRateBps) / 10000);
      const totalCents = subtotalCents + taxCents;

      const method = dto.payment.method;
      let tenderedUsdCents = totalCents;
      let tenderedKhr = 0;
      let changeCents = 0;

      if (method === PaymentMethod.CASH) {
        tenderedUsdCents = dto.payment.tenderedUsdCents ?? 0;
        tenderedKhr = dto.payment.tenderedKhr ?? 0;
        const khrInCents = Math.round(
          (tenderedKhr * 100) / Math.max(1, branch.exchangeRateKhr),
        );
        const totalReceivedCents = tenderedUsdCents + khrInCents;
        if (totalReceivedCents < totalCents) {
          throw new BadRequestException('Cash tendered is less than order total');
        }
        changeCents = totalReceivedCents - totalCents;
      }

      const orderNumber = await this.nextOrderNumber(tx, branchId);

      return tx.order.create({
        data: {
          orderNumber,
          branchId,
          shiftId: activeShift.id,
          cashierId: actor.id,
          customerId,
          customerName,
          orderType: dto.orderType ?? OrderType.DINE_IN,
          status: OrderStatus.COMPLETED,
          subtotalCents,
          taxRateBps: branch.taxRateBps,
          taxCents,
          totalCents,
          exchangeRateKhr: branch.exchangeRateKhr,
          notes: dto.notes?.trim() || null,
          items: {
            create: preparedItems.map((item) => ({
              productId: item.productId,
              variantId: item.variantId,
              productNameEn: item.productNameEn,
              productNameKm: item.productNameKm,
              variantNameEn: item.variantNameEn,
              variantNameKm: item.variantNameKm,
              unitPriceCents: item.unitPriceCents,
              modifierTotalCents: item.modifierTotalCents,
              quantity: item.quantity,
              lineTotalCents: item.lineTotalCents,
              note: item.note,
              modifiers: {
                create: item.modifiers,
              },
            })),
          },
          payments: {
            create: {
              branchId,
              shiftId: activeShift.id,
              method,
              status: PaymentStatus.PAID,
              amountCents: totalCents,
              tenderedUsdCents,
              tenderedKhr,
              changeCents,
              reference: dto.payment.reference?.trim() || null,
            },
          },
        },
        include: ORDER_INCLUDE,
      });
    });

    void this.activityLogsService?.record({
      userId: actor.id,
      action: 'ORDER_CREATED',
      targetType: 'Order',
      targetId: created.id,
      summary: `Created order ${created.orderNumber} ($${(created.totalCents / 100).toFixed(2)})`,
      metadata: {
        branchId: created.branchId,
        shiftId: created.shiftId,
        totalCents: created.totalCents,
      },
    });

    return created;
  }

  /** Lists branch-scoped orders with optional shift, customer, status, and search filters. */
  async listOrders(query: ListOrdersQueryDto, actor: AuthenticatedUser) {
    const where: Prisma.OrderWhereInput = {
      ...buildBranchScopedWhere(actor, query.branchId),
    };

    if (query.shiftId) where.shiftId = query.shiftId;
    if (query.customerId) where.customerId = query.customerId;
    if (query.status) where.status = query.status;

    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { orderNumber: { contains: term, mode: 'insensitive' } },
        { customerName: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: ORDER_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: query.skip,
        take: query.limit,
      }),
      this.prisma.order.count({ where }),
    ]);

    return { items, total };
  }

  /** Fetches a single order by ID while enforcing branch access. */
  async getOrderById(id: string, actor: AuthenticatedUser) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: ORDER_INCLUDE,
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }
    assertBranchAccess(actor, order.branchId);
    return order;
  }

  /** Voids or refunds a completed order and updates its payment statuses inside a transaction. */
  async voidOrRefundOrder(
    id: string,
    dto: VoidOrderDto,
    actor: AuthenticatedUser,
    targetStatus: 'VOIDED' | 'REFUNDED',
  ) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.order.findUnique({
        where: { id },
        select: { id: true, branchId: true, status: true, orderNumber: true },
      });
      if (!existing) {
        throw new NotFoundException('Order not found');
      }
      assertBranchAccess(actor, existing.branchId);

      if (existing.status !== OrderStatus.COMPLETED) {
        throw new BadRequestException(
          `Only completed orders can be ${targetStatus.toLowerCase()}`,
        );
      }

      const paymentStatus =
        targetStatus === 'REFUNDED'
          ? PaymentStatus.REFUNDED
          : PaymentStatus.VOIDED;

      await tx.payment.updateMany({
        where: { orderId: id },
        data: { status: paymentStatus },
      });

      return tx.order.update({
        where: { id },
        data: {
          status:
            targetStatus === 'REFUNDED'
              ? OrderStatus.REFUNDED
              : OrderStatus.VOIDED,
          voidedAt: new Date(),
          voidedById: actor.id,
          voidReason: dto.reason.trim(),
        },
        include: ORDER_INCLUDE,
      });
    });

    void this.activityLogsService?.record({
      userId: actor.id,
      action: targetStatus === 'REFUNDED' ? 'ORDER_REFUNDED' : 'ORDER_VOIDED',
      targetType: 'Order',
      targetId: updated.id,
      summary: `${targetStatus === 'REFUNDED' ? 'Refunded' : 'Voided'} order ${updated.orderNumber}: ${dto.reason.trim()}`,
    });

    return updated;
  }
}
