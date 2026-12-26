import {
  computeLineTotalCents,
  computeTaxCents,
  computeUnitPriceCents,
  type PosCartItem,
  type PosOrderType,
  type PosPaymentMethod,
  type PosPreviewReceipt,
} from '~/types/pos';

export type CustomerDisplayStatus =
  | 'IDLE'
  | 'ORDERING'
  | 'CHECKOUT'
  | 'COMPLETED';

export type CustomerDisplayDriverKind = 'tablet' | 'hardware';

export interface CustomerDisplayModifier {
  groupNameEn: string;
  groupNameKm?: string | null;
  optionNameEn: string;
  optionNameKm?: string | null;
  priceDeltaCents: number;
}

export interface CustomerDisplayItem {
  key: string;
  productId: string;
  nameEn: string;
  nameKm?: string | null;
  imageUrl?: string | null;
  variantNameEn?: string | null;
  variantNameKm?: string | null;
  modifiers: CustomerDisplayModifier[];
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
  note?: string;
}

export interface CustomerDisplayReceipt {
  orderNumber: string;
  totalCents: number;
  tenderedUsdCents: number;
  tenderedKhr: number;
  changeCents: number;
}

export interface CustomerDisplayPayload {
  status: CustomerDisplayStatus;
  branchName: string;
  orderType: PosOrderType;
  paymentMethod: PosPaymentMethod;
  customerName?: string;
  items: CustomerDisplayItem[];
  subtotalCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
  exchangeRateKhr: number;
  receipt?: CustomerDisplayReceipt | null;
}

export interface CustomerDisplaySnapshot extends CustomerDisplayPayload {
  code: string;
  branchId: string;
  updatedAt: string;
}

export interface CustomerDisplaySession {
  code: string;
  branchId: string;
  branchName: string;
  connectedCount: number;
  expiresAt: string;
}

/**
 * Pluggable transport contract for optional customer-facing displays.
 * Tablet SSE is implemented first; hardware machine drivers (e.g. WebSerial/ESC-POS)
 * can implement this exact interface in the future without changing POS code.
 */
export interface CustomerDisplayDriver {
  readonly id: string;
  readonly kind: CustomerDisplayDriverKind;
  createSession(branchId?: string): Promise<CustomerDisplaySession>;
  getStatus(code: string): Promise<CustomerDisplaySession>;
  publish(
    code: string,
    payload: CustomerDisplayPayload,
  ): Promise<{ connectedCount: number; updatedAt: string }>;
  closeSession(code: string): Promise<void>;
}

/** Maps POS cart state into a sanitized customer-facing display payload. */
export function buildCustomerDisplayPayload(input: {
  items: PosCartItem[];
  branchName: string;
  orderType: PosOrderType;
  paymentMethod: PosPaymentMethod;
  customerName: string;
  exchangeRateKhr: number;
  taxRateBps: number;
  checkoutOpen: boolean;
  completedReceipt?: PosPreviewReceipt | null;
}): CustomerDisplayPayload {
  const receipt = input.completedReceipt ?? null;
  const sourceItems = receipt ? receipt.items : input.items;

  const items: CustomerDisplayItem[] = sourceItems.map((item) => ({
    key: item.key,
    productId: item.product.id,
    nameEn: item.product.nameEn,
    nameKm: item.product.nameKm ?? null,
    imageUrl: item.product.imageUrl ?? null,
    variantNameEn: item.variant?.nameEn ?? null,
    variantNameKm: item.variant?.nameKm ?? null,
    modifiers: item.modifiers.map((mod) => ({
      groupNameEn: mod.groupNameEn,
      groupNameKm: mod.groupNameKm ?? null,
      optionNameEn: mod.optionNameEn,
      optionNameKm: mod.optionNameKm ?? null,
      priceDeltaCents: mod.priceDeltaCents,
    })),
    quantity: item.quantity,
    unitPriceCents: computeUnitPriceCents(
      item.product,
      item.variant,
      item.modifiers,
    ),
    lineTotalCents: computeLineTotalCents(item),
    note: item.note.trim() || undefined,
  }));

  const subtotalCents = receipt
    ? receipt.subtotalCents
    : items.reduce((sum, item) => sum + item.lineTotalCents, 0);
  const taxCents = receipt
    ? receipt.taxCents
    : computeTaxCents(subtotalCents, input.taxRateBps);
  const totalCents = receipt ? receipt.totalCents : subtotalCents + taxCents;

  let status: CustomerDisplayStatus = 'IDLE';
  if (receipt) {
    status = 'COMPLETED';
  } else if (items.length > 0 && input.checkoutOpen) {
    status = 'CHECKOUT';
  } else if (items.length > 0) {
    status = 'ORDERING';
  }

  return {
    status,
    branchName: input.branchName,
    orderType: receipt ? receipt.orderType : input.orderType,
    paymentMethod: receipt ? receipt.paymentMethod : input.paymentMethod,
    customerName: (receipt ? receipt.customerName : input.customerName).trim(),
    items,
    subtotalCents,
    taxRateBps: input.taxRateBps,
    taxCents,
    totalCents,
    exchangeRateKhr: input.exchangeRateKhr,
    receipt: receipt
      ? {
          orderNumber: receipt.orderNumber,
          totalCents: receipt.totalCents,
          tenderedUsdCents: receipt.tenderedUsdCents,
          tenderedKhr: receipt.tenderedKhr,
          changeCents: receipt.changeCents,
        }
      : null,
  };
}
