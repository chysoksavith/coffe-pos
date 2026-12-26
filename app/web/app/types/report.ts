import type { PosPaymentMethod } from './pos';

export interface ReportRangeMeta {
  startDate: string;
  endDate: string;
  timezone: string;
  branchId?: string | null;
}

export interface PaymentMethodBreakdownItem {
  method: PosPaymentMethod;
  amountCents: number;
  count: number;
  percentage: number;
}

export interface DailySalesPoint {
  date: string;
  revenueCents: number;
  orderCount: number;
  voidedCount: number;
}

export interface SalesSummaryReport {
  range: ReportRangeMeta;
  kpis: {
    revenueCents: number;
    subtotalCents: number;
    taxCents: number;
    discountCents: number;
    orderCount: number;
    averageTicketCents: number;
    voidedCount: number;
    voidedCents: number;
    refundedCount: number;
    refundedCents: number;
  };
  paymentBreakdown: PaymentMethodBreakdownItem[];
  dailyTrend: DailySalesPoint[];
}

export interface TopProductReportRow {
  productId: string;
  sku: string;
  productNameEn: string;
  productNameKm: string | null;
  categoryNameEn: string;
  categoryNameKm: string | null;
  quantity: number;
  revenueCents: number;
}

export interface TopCategoryReportRow {
  categoryId: string;
  nameEn: string;
  nameKm: string | null;
  quantity: number;
  revenueCents: number;
}

export interface TopProductsReport {
  range: ReportRangeMeta;
  products: TopProductReportRow[];
  categories: TopCategoryReportRow[];
}

export interface BranchComparisonRow {
  branchId: string;
  branchCode: string;
  branchName: string;
  isActive: boolean;
  exchangeRateKhr: number;
  revenueCents: number;
  taxCents: number;
  orderCount: number;
  averageTicketCents: number;
  voidedCount: number;
  refundedCount: number;
  revenueSharePct: number;
}

export interface BranchComparisonReport {
  range: ReportRangeMeta;
  totals: {
    revenueCents: number;
    orderCount: number;
  };
  branches: BranchComparisonRow[];
}
