import type { PaginationMeta } from './auth';

export type ShiftStatus = 'OPEN' | 'CLOSED';
export type CashMovementType = 'PAY_IN' | 'PAY_OUT';

export interface ShiftUserSummary {
  id: string;
  name: string;
  email: string;
}

export interface ShiftBranchSummary {
  id: string;
  code: string;
  name: string;
  currency: string;
  exchangeRateKhr: number;
}

export interface CashMovementRecord {
  id: string;
  shiftId: string;
  type: CashMovementType;
  amountCents: number;
  reason: string;
  createdById: string;
  createdAt: string;
  createdBy: ShiftUserSummary;
}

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

export interface ShiftRecord {
  id: string;
  branchId: string;
  cashierId: string;
  openedAt: string;
  closedAt: string | null;
  openingCashCents: number;
  expectedCashCents: number | null;
  countedCashCents: number | null;
  varianceCents: number | null;
  notes: string | null;
  status: ShiftStatus;
  createdAt: string;
  updatedAt: string;
  branch: ShiftBranchSummary;
  cashier: ShiftUserSummary;
  cashMovements: CashMovementRecord[];
  summary: ShiftCashSummary;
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

export interface ShiftListResponse {
  success: boolean;
  message: string;
  data: ShiftRecord[];
  meta: PaginationMeta;
  summary: ZReportAggregateSummary;
}
