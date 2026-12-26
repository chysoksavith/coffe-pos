import type { PosOrderType, PosPaymentMethod } from './pos';

export type OrderStatus = 'COMPLETED' | 'VOIDED' | 'REFUNDED';
export type PaymentStatus = 'PAID' | 'VOIDED' | 'REFUNDED';

export interface OrderItemModifierRecord {
  id: string;
  nameEn: string;
  nameKm: string | null;
  priceDeltaCents: number;
}

export interface OrderItemRecord {
  id: string;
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
  modifiers: OrderItemModifierRecord[];
}

export interface OrderPaymentRecord {
  id: string;
  method: PosPaymentMethod;
  status: PaymentStatus;
  amountCents: number;
  tenderedUsdCents: number;
  tenderedKhr: number;
  changeCents: number;
  reference: string | null;
  createdAt: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  branchId: string;
  shiftId: string;
  cashierId: string;
  customerId: string | null;
  customerName: string | null;
  orderType: PosOrderType;
  status: OrderStatus;
  subtotalCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
  exchangeRateKhr: number;
  notes: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  createdAt: string;
  branch: {
    id: string;
    code: string;
    name: string;
  };
  cashier: {
    id: string;
    name: string;
    email: string;
  };
  voidedBy?: {
    id: string;
    name: string;
    email: string;
  } | null;
  customer?: {
    id: string;
    code: string;
    name: string;
    phone: string | null;
    isWalkIn: boolean;
  } | null;
  items: OrderItemRecord[];
  payments: OrderPaymentRecord[];
}

export interface DashboardRecentOrder {
  id: string;
  orderNumber: string;
  customerName: string | null;
  totalCents: number;
  status: OrderStatus;
  createdAt: string;
}

export interface DashboardOpenShift {
  id: string;
  openedAt: string;
  openingCashCents: number;
  branch: {
    id: string;
    code: string;
    name: string;
  };
  cashier: {
    id: string;
    name: string;
  };
  ordersCount: number;
  salesCents: number;
}

export interface DashboardSummary {
  kpis: {
    todayRevenueCents: number;
    todayOrdersCount: number;
    todayAvgTicketCents: number;
    periodRevenueCents: number;
    periodOrdersCount: number;
    periodVoidedCount: number;
    openShiftsCount: number;
    activeCustomersCount: number;
  };
  todayPaymentBreakdown: Array<{
    method: PosPaymentMethod;
    amountCents: number;
    count: number;
  }>;
  openShifts: DashboardOpenShift[];
  dailyTrend: Array<{
    date: string;
    revenueCents: number;
    ordersCount: number;
  }>;
  categoryBreakdown: Array<{
    categoryId: string;
    nameEn: string;
    nameKm: string | null;
    quantity: number;
    revenueCents: number;
  }>;
  topProducts: Array<{
    productId: string;
    productNameEn: string;
    productNameKm: string | null;
    quantity: number;
    revenueCents: number;
  }>;
  recentOrders: DashboardRecentOrder[];
}
