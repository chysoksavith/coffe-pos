import {
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import {
  assertBranchAccess,
  buildBranchScopedWhere,
} from '../../common/utils/branch-access.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type {
  ReportQueryDto,
  TopProductsReportQueryDto,
} from './dto/report-query.dto.js';

const DEFAULT_TIMEZONE = 'Asia/Phnom_Penh';
const MAX_RANGE_DAYS = 366;
const DAY_MS = 24 * 60 * 60 * 1000;

interface ResolvedDateRange {
  startDate: string;
  endDate: string;
  rangeStart: Date;
  rangeEndExclusive: Date;
  timezone: string;
  dayKeys: string[];
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Resolves the IANA timezone for the requested branch (defaults to Asia/Phnom_Penh). */
  private async resolveTimezone(branchId?: string): Promise<string> {
    if (!branchId) {
      return DEFAULT_TIMEZONE;
    }
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: { timezone: true },
    });
    return branch?.timezone?.trim() || DEFAULT_TIMEZONE;
  }

  /** Formats a UTC Date as a YYYY-MM-DD string in the target IANA timezone. */
  private formatDateInTimezone(date: Date, timezone: string): string {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
    const month = parts.find((p) => p.type === 'month')?.value ?? '01';
    const day = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${year}-${month}-${day}`;
  }

  /** Converts a local YYYY-MM-DD midnight in the given IANA timezone to a UTC Date. */
  private localMidnightToUtc(dateStr: string, timezone: string): Date {
    const [yStr, mStr, dStr] = dateStr.split('-');
    const year = Number(yStr);
    const month = Number(mStr);
    const day = Number(dStr);
    const utcGuess = Date.UTC(year, month - 1, day, 0, 0, 0);

    // Compute timezone offset at utcGuess using Intl parts.
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(new Date(utcGuess));

    const get = (type: string) =>
      Number(parts.find((p) => p.type === type)?.value ?? 0);
    const hour = get('hour') === 24 ? 0 : get('hour');
    const asUtc = Date.UTC(
      get('year'),
      get('month') - 1,
      get('day'),
      hour,
      get('minute'),
      get('second'),
    );
    const offsetMs = asUtc - utcGuess;
    return new Date(utcGuess - offsetMs);
  }

  /** Adds a number of calendar days to a YYYY-MM-DD string. */
  private addDays(dateStr: string, days: number): string {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y!, m! - 1, d! + days));
    return dt.toISOString().slice(0, 10);
  }

  /** Parses and validates the requested date range using the resolved branch timezone. */
  private async resolveDateRange(
    query: ReportQueryDto,
  ): Promise<ResolvedDateRange> {
    const timezone = await this.resolveTimezone(query.branchId);
    const todayStr = this.formatDateInTimezone(new Date(), timezone);
    const endDate = query.endDate ?? todayStr;
    const startDate = query.startDate ?? this.addDays(endDate, -6);

    const startMs = Date.parse(`${startDate}T00:00:00Z`);
    const endMs = Date.parse(`${endDate}T00:00:00Z`);
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
      throw new BadRequestException('Invalid date range');
    }
    if (startMs > endMs) {
      throw new BadRequestException('startDate must be on or before endDate');
    }

    const totalDays = Math.floor((endMs - startMs) / DAY_MS) + 1;
    if (totalDays > MAX_RANGE_DAYS) {
      throw new BadRequestException(
        `Date range cannot exceed ${MAX_RANGE_DAYS} days`,
      );
    }

    const dayKeys: string[] = [];
    for (let i = 0; i < totalDays; i += 1) {
      dayKeys.push(this.addDays(startDate, i));
    }

    const rangeStart = this.localMidnightToUtc(startDate, timezone);
    const rangeEndExclusive = this.localMidnightToUtc(
      this.addDays(endDate, 1),
      timezone,
    );

    return {
      startDate,
      endDate,
      rangeStart,
      rangeEndExclusive,
      timezone,
      dayKeys,
    };
  }

  /** Builds a parameterized SQL branch filter fragment for raw analytics queries. */
  private buildBranchSqlFilter(
    branchWhere: { branchId?: string | { in: string[] } },
    alias = 'o',
  ): Prisma.Sql {
    const col = Prisma.raw(`${alias}."branchId"`);
    if (typeof branchWhere.branchId === 'string') {
      return Prisma.sql`AND ${col} = ${branchWhere.branchId}`;
    }
    if (branchWhere.branchId && 'in' in branchWhere.branchId) {
      if (branchWhere.branchId.in.length === 0) {
        return Prisma.sql`AND 1 = 0`;
      }
      return Prisma.sql`AND ${col} IN (${Prisma.join(branchWhere.branchId.in)})`;
    }
    return Prisma.empty;
  }

  /** Escapes a single CSV field and neutralizes spreadsheet formula prefixes. */
  private escapeCsvCell(value: string | number | null | undefined): string {
    const raw = value === null || value === undefined ? '' : String(value);
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    if (/[",\n\r]/.test(safe)) {
      return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
  }

  /** Returns summary KPIs, daily trend, and payment method breakdown for the date range and branch scope. */
  async getSummary(query: ReportQueryDto, actor: AuthenticatedUser) {
    if (query.branchId) {
      assertBranchAccess(actor, query.branchId);
    }
    const branchWhere = buildBranchScopedWhere(actor, query.branchId);
    const branchSql = this.buildBranchSqlFilter(branchWhere, 'o');
    const paymentBranchSql = this.buildBranchSqlFilter(branchWhere, 'p');
    const range = await this.resolveDateRange(query);

    const [totalsRows, dailyRows, paymentRows] = await Promise.all([
      this.prisma.$queryRaw<
        Array<{
          revenueCents: number;
          subtotalCents: number;
          taxCents: number;
          orderCount: number;
          voidedCount: number;
          voidedCents: number;
          refundedCount: number;
          refundedCents: number;
        }>
      >(Prisma.sql`
        SELECT
          COALESCE(SUM(CASE WHEN o."status" = 'COMPLETED' THEN o."totalCents" ELSE 0 END), 0)::int AS "revenueCents",
          COALESCE(SUM(CASE WHEN o."status" = 'COMPLETED' THEN o."subtotalCents" ELSE 0 END), 0)::int AS "subtotalCents",
          COALESCE(SUM(CASE WHEN o."status" = 'COMPLETED' THEN o."taxCents" ELSE 0 END), 0)::int AS "taxCents",
          COUNT(*) FILTER (WHERE o."status" = 'COMPLETED')::int AS "orderCount",
          COUNT(*) FILTER (WHERE o."status" = 'VOIDED')::int AS "voidedCount",
          COALESCE(SUM(CASE WHEN o."status" = 'VOIDED' THEN o."totalCents" ELSE 0 END), 0)::int AS "voidedCents",
          COUNT(*) FILTER (WHERE o."status" = 'REFUNDED')::int AS "refundedCount",
          COALESCE(SUM(CASE WHEN o."status" = 'REFUNDED' THEN o."totalCents" ELSE 0 END), 0)::int AS "refundedCents"
        FROM "Order" o
        WHERE o."createdAt" >= ${range.rangeStart}
          AND o."createdAt" < ${range.rangeEndExclusive}
          ${branchSql}
      `),
      this.prisma.$queryRaw<
        Array<{
          date: string;
          revenueCents: number;
          orderCount: number;
          voidedCount: number;
        }>
      >(Prisma.sql`
        SELECT
          to_char((o."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${range.timezone}, 'YYYY-MM-DD') AS "date",
          COALESCE(SUM(CASE WHEN o."status" = 'COMPLETED' THEN o."totalCents" ELSE 0 END), 0)::int AS "revenueCents",
          COUNT(*) FILTER (WHERE o."status" = 'COMPLETED')::int AS "orderCount",
          COUNT(*) FILTER (WHERE o."status" <> 'COMPLETED')::int AS "voidedCount"
        FROM "Order" o
        WHERE o."createdAt" >= ${range.rangeStart}
          AND o."createdAt" < ${range.rangeEndExclusive}
          ${branchSql}
        GROUP BY 1
        ORDER BY 1 ASC
      `),
      this.prisma.$queryRaw<
        Array<{
          method: string;
          amountCents: number;
          count: number;
        }>
      >(Prisma.sql`
        SELECT
          p."method"::text AS "method",
          COALESCE(SUM(p."amountCents"), 0)::int AS "amountCents",
          COUNT(*)::int AS "count"
        FROM "Payment" p
        WHERE p."status" = 'PAID'
          AND p."createdAt" >= ${range.rangeStart}
          AND p."createdAt" < ${range.rangeEndExclusive}
          ${paymentBranchSql}
        GROUP BY p."method"
        ORDER BY "amountCents" DESC
      `),
    ]);

    const totals = totalsRows[0] ?? {
      revenueCents: 0,
      subtotalCents: 0,
      taxCents: 0,
      orderCount: 0,
      voidedCount: 0,
      voidedCents: 0,
      refundedCount: 0,
      refundedCents: 0,
    };

    const revenueCents = Number(totals.revenueCents) || 0;
    const subtotalCents = Number(totals.subtotalCents) || 0;
    const taxCents = Number(totals.taxCents) || 0;
    const orderCount = Number(totals.orderCount) || 0;
    const voidedCount = Number(totals.voidedCount) || 0;
    const voidedCents = Number(totals.voidedCents) || 0;
    const refundedCount = Number(totals.refundedCount) || 0;
    const refundedCents = Number(totals.refundedCents) || 0;
    const averageTicketCents =
      orderCount > 0 ? Math.round(revenueCents / orderCount) : 0;

    const dailyMap = new Map<
      string,
      { date: string; revenueCents: number; orderCount: number; voidedCount: number }
    >();
    for (const key of range.dayKeys) {
      dailyMap.set(key, {
        date: key,
        revenueCents: 0,
        orderCount: 0,
        voidedCount: 0,
      });
    }
    for (const row of dailyRows) {
      const bucket = dailyMap.get(row.date);
      if (bucket) {
        bucket.revenueCents = Number(row.revenueCents) || 0;
        bucket.orderCount = Number(row.orderCount) || 0;
        bucket.voidedCount = Number(row.voidedCount) || 0;
      }
    }

    const methods = ['CASH', 'KHQR', 'CARD'] as const;
    const paymentByMethod = new Map(
      paymentRows.map((r) => [
        r.method,
        {
          amountCents: Number(r.amountCents) || 0,
          count: Number(r.count) || 0,
        },
      ]),
    );
    const totalPaymentsCents = paymentRows.reduce(
      (sum, r) => sum + (Number(r.amountCents) || 0),
      0,
    );

    const paymentBreakdown = methods.map((method) => {
      const entry = paymentByMethod.get(method) ?? { amountCents: 0, count: 0 };
      const percentage =
        totalPaymentsCents > 0
          ? Number(((entry.amountCents / totalPaymentsCents) * 100).toFixed(1))
          : 0;
      return {
        method,
        amountCents: entry.amountCents,
        count: entry.count,
        percentage,
      };
    });

    return {
      range: {
        startDate: range.startDate,
        endDate: range.endDate,
        timezone: range.timezone,
        branchId: query.branchId ?? null,
      },
      kpis: {
        revenueCents,
        subtotalCents,
        taxCents,
        discountCents: 0,
        orderCount,
        averageTicketCents,
        voidedCount,
        voidedCents,
        refundedCount,
        refundedCents,
      },
      paymentBreakdown,
      dailyTrend: Array.from(dailyMap.values()),
    };
  }

  /** Returns best-selling products and categories for the date range and branch scope. */
  async getTopProducts(
    query: TopProductsReportQueryDto,
    actor: AuthenticatedUser,
  ) {
    if (query.branchId) {
      assertBranchAccess(actor, query.branchId);
    }
    const branchWhere = buildBranchScopedWhere(actor, query.branchId);
    const branchSql = this.buildBranchSqlFilter(branchWhere, 'o');
    const range = await this.resolveDateRange(query);
    const limit = query.limit ?? 10;

    const [products, categories] = await Promise.all([
      this.prisma.$queryRaw<
        Array<{
          productId: string;
          sku: string;
          productNameEn: string;
          productNameKm: string | null;
          categoryNameEn: string;
          categoryNameKm: string | null;
          quantity: number;
          revenueCents: number;
        }>
      >(Prisma.sql`
        SELECT
          oi."productId" AS "productId",
          p."sku" AS "sku",
          MAX(oi."productNameEn") AS "productNameEn",
          MAX(oi."productNameKm") AS "productNameKm",
          c."nameEn" AS "categoryNameEn",
          c."nameKm" AS "categoryNameKm",
          COALESCE(SUM(oi."quantity"), 0)::int AS "quantity",
          COALESCE(SUM(oi."lineTotalCents"), 0)::int AS "revenueCents"
        FROM "OrderItem" oi
        INNER JOIN "Order" o ON o."id" = oi."orderId"
        INNER JOIN "Product" p ON p."id" = oi."productId"
        INNER JOIN "Category" c ON c."id" = p."categoryId"
        WHERE o."status" = 'COMPLETED'
          AND o."createdAt" >= ${range.rangeStart}
          AND o."createdAt" < ${range.rangeEndExclusive}
          ${branchSql}
        GROUP BY oi."productId", p."sku", c."nameEn", c."nameKm"
        ORDER BY "revenueCents" DESC, "quantity" DESC
        LIMIT ${limit}
      `),
      this.prisma.$queryRaw<
        Array<{
          categoryId: string;
          nameEn: string;
          nameKm: string | null;
          quantity: number;
          revenueCents: number;
        }>
      >(Prisma.sql`
        SELECT
          c."id" AS "categoryId",
          c."nameEn" AS "nameEn",
          c."nameKm" AS "nameKm",
          COALESCE(SUM(oi."quantity"), 0)::int AS "quantity",
          COALESCE(SUM(oi."lineTotalCents"), 0)::int AS "revenueCents"
        FROM "OrderItem" oi
        INNER JOIN "Order" o ON o."id" = oi."orderId"
        INNER JOIN "Product" p ON p."id" = oi."productId"
        INNER JOIN "Category" c ON c."id" = p."categoryId"
        WHERE o."status" = 'COMPLETED'
          AND o."createdAt" >= ${range.rangeStart}
          AND o."createdAt" < ${range.rangeEndExclusive}
          ${branchSql}
        GROUP BY c."id", c."nameEn", c."nameKm"
        ORDER BY "revenueCents" DESC, "quantity" DESC
      `),
    ]);

    return {
      range: {
        startDate: range.startDate,
        endDate: range.endDate,
        timezone: range.timezone,
        branchId: query.branchId ?? null,
      },
      products: products.map((p) => ({
        ...p,
        quantity: Number(p.quantity) || 0,
        revenueCents: Number(p.revenueCents) || 0,
      })),
      categories: categories.map((c) => ({
        ...c,
        quantity: Number(c.quantity) || 0,
        revenueCents: Number(c.revenueCents) || 0,
      })),
    };
  }

  /** Returns branch-by-branch sales comparison across all branches (requires branch:manage_all). */
  async getBranchComparison(query: ReportQueryDto) {
    const range = await this.resolveDateRange({
      startDate: query.startDate,
      endDate: query.endDate,
    });

    const rows = await this.prisma.$queryRaw<
      Array<{
        branchId: string;
        branchCode: string;
        branchName: string;
        isActive: boolean;
        exchangeRateKhr: number;
        revenueCents: number;
        taxCents: number;
        orderCount: number;
        voidedCount: number;
        refundedCount: number;
      }>
    >(Prisma.sql`
      SELECT
        b."id" AS "branchId",
        b."code" AS "branchCode",
        b."name" AS "branchName",
        b."isActive" AS "isActive",
        b."exchangeRateKhr" AS "exchangeRateKhr",
        COALESCE(SUM(CASE WHEN o."status" = 'COMPLETED' THEN o."totalCents" ELSE 0 END), 0)::int AS "revenueCents",
        COALESCE(SUM(CASE WHEN o."status" = 'COMPLETED' THEN o."taxCents" ELSE 0 END), 0)::int AS "taxCents",
        COUNT(o."id") FILTER (WHERE o."status" = 'COMPLETED')::int AS "orderCount",
        COUNT(o."id") FILTER (WHERE o."status" = 'VOIDED')::int AS "voidedCount",
        COUNT(o."id") FILTER (WHERE o."status" = 'REFUNDED')::int AS "refundedCount"
      FROM "Branch" b
      LEFT JOIN "Order" o
        ON o."branchId" = b."id"
        AND o."createdAt" >= ${range.rangeStart}
        AND o."createdAt" < ${range.rangeEndExclusive}
      GROUP BY b."id", b."code", b."name", b."isActive", b."exchangeRateKhr"
      ORDER BY "revenueCents" DESC, b."name" ASC
    `);

    const totalRevenueCents = rows.reduce(
      (sum, r) => sum + (Number(r.revenueCents) || 0),
      0,
    );
    const totalOrdersCount = rows.reduce(
      (sum, r) => sum + (Number(r.orderCount) || 0),
      0,
    );

    const branches = rows.map((row) => {
      const revenueCents = Number(row.revenueCents) || 0;
      const orderCount = Number(row.orderCount) || 0;
      return {
        branchId: row.branchId,
        branchCode: row.branchCode,
        branchName: row.branchName,
        isActive: row.isActive,
        exchangeRateKhr: Number(row.exchangeRateKhr) || 4100,
        revenueCents,
        taxCents: Number(row.taxCents) || 0,
        orderCount,
        averageTicketCents:
          orderCount > 0 ? Math.round(revenueCents / orderCount) : 0,
        voidedCount: Number(row.voidedCount) || 0,
        refundedCount: Number(row.refundedCount) || 0,
        revenueSharePct:
          totalRevenueCents > 0
            ? Number(((revenueCents / totalRevenueCents) * 100).toFixed(1))
            : 0,
      };
    });

    return {
      range: {
        startDate: range.startDate,
        endDate: range.endDate,
        timezone: range.timezone,
      },
      totals: {
        revenueCents: totalRevenueCents,
        orderCount: totalOrdersCount,
      },
      branches,
    };
  }

  /** Generates a branch-scoped CSV sales report for accounting export. */
  async exportOrdersCsv(query: ReportQueryDto, actor: AuthenticatedUser) {
    if (query.branchId) {
      assertBranchAccess(actor, query.branchId);
    }
    const branchWhere = buildBranchScopedWhere(actor, query.branchId);
    const range = await this.resolveDateRange(query);

    const orders = await this.prisma.order.findMany({
      where: {
        ...branchWhere,
        createdAt: {
          gte: range.rangeStart,
          lt: range.rangeEndExclusive,
        },
      },
      include: {
        branch: { select: { code: true, name: true } },
        cashier: { select: { name: true } },
        payments: { select: { method: true, amountCents: true, status: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    const header = [
      'Date',
      'Order Number',
      'Branch Code',
      'Branch Name',
      'Cashier',
      'Customer',
      'Order Type',
      'Status',
      'Payment Methods',
      'Subtotal (USD)',
      'Tax (USD)',
      'Total (USD)',
      'Exchange Rate (KHR)',
      'Total (KHR)',
    ];

    const lines = [header.map((h) => this.escapeCsvCell(h)).join(',')];

    for (const order of orders) {
      const localDate = this.formatDateInTimezone(order.createdAt, range.timezone);
      const methods = Array.from(new Set(order.payments.map((p) => p.method))).join(
        ' / ',
      );
      const totalKhr = Math.round((order.totalCents / 100) * order.exchangeRateKhr);
      const row = [
        localDate,
        order.orderNumber,
        order.branch.code,
        order.branch.name,
        order.cashier.name,
        order.customerName ?? 'Walk-In Customer',
        order.orderType,
        order.status,
        methods,
        (order.subtotalCents / 100).toFixed(2),
        (order.taxCents / 100).toFixed(2),
        (order.totalCents / 100).toFixed(2),
        order.exchangeRateKhr,
        totalKhr,
      ];
      lines.push(row.map((cell) => this.escapeCsvCell(cell)).join(','));
    }

    const filename = `sales-report-${range.startDate}_to_${range.endDate}.csv`;
    return {
      filename,
      csv: lines.join('\r\n'),
    };
  }
}
