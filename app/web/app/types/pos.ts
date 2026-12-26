import type {
  BranchMenuItem,
  ModifierOptionItem,
  ProductVariantItem,
} from '~/types/menu';

export type PosOrderType = 'DINE_IN' | 'TAKEAWAY';
export type PosPaymentMethod = 'CASH' | 'KHQR' | 'CARD';

export interface PosSelectedModifier {
  groupId: string;
  groupNameEn: string;
  groupNameKm: string | null;
  optionId: string;
  optionNameEn: string;
  optionNameKm: string | null;
  priceDeltaCents: number;
}

export interface PosCartItem {
  key: string;
  product: BranchMenuItem;
  variant: ProductVariantItem | null;
  modifiers: PosSelectedModifier[];
  quantity: number;
  note: string;
}

export interface PosPreviewReceipt {
  orderNumber: string;
  createdAt: string;
  branchName: string;
  cashierName: string;
  orderType: PosOrderType;
  customerName: string;
  paymentMethod: PosPaymentMethod;
  items: PosCartItem[];
  subtotalCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
  exchangeRateKhr: number;
  tenderedUsdCents: number;
  tenderedKhr: number;
  changeCents: number;
}

/** Computes the unit price in integer USD cents for a drink with its variant and modifiers. */
export function computeUnitPriceCents(
  product: BranchMenuItem,
  variant: ProductVariantItem | null,
  modifiers: Pick<PosSelectedModifier, 'priceDeltaCents'>[],
): number {
  const base = product.effectivePriceCents;
  const variantDelta = variant?.priceDeltaCents ?? 0;
  const modDelta = modifiers.reduce((sum, m) => sum + m.priceDeltaCents, 0);
  return Math.max(0, base + variantDelta + modDelta);
}

/** Computes the line total in integer USD cents for a cart item. */
export function computeLineTotalCents(item: PosCartItem): number {
  return (
    computeUnitPriceCents(item.product, item.variant, item.modifiers) *
    item.quantity
  );
}

/** Computes integer tax cents from subtotal cents and branch tax basis points (e.g. 1000 = 10%). */
export function computeTaxCents(
  subtotalCents: number,
  taxRateBps: number,
): number {
  if (taxRateBps <= 0 || subtotalCents <= 0) return 0;
  return Math.round((subtotalCents * taxRateBps) / 10000);
}

/** Builds a deterministic cart item key from product, variant, modifiers, and note. */
export function buildCartItemKey(
  productId: string,
  variant: ProductVariantItem | null,
  modifiers: PosSelectedModifier[],
  note: string,
): string {
  const variantKey = variant?.id ?? variant?.nameEn ?? 'base';
  const modKeys = modifiers
    .map((m) => m.optionId)
    .sort()
    .join(',');
  const cleanNote = note.trim().toLowerCase();
  return `${productId}::${variantKey}::${modKeys}::${cleanNote}`;
}

/** Returns true if a product has variants or active modifier options that require customization. */
export function isCustomizableProduct(product: BranchMenuItem): boolean {
  if (product.variants.length > 0) return true;
  return product.modifierGroups.some(
    (link) => link.group.isActive && link.group.options.length > 0,
  );
}

/** Converts a KHR amount into integer USD cents using the branch exchange rate. */
export function khrToCents(khr: number, exchangeRateKhr: number): number {
  if (!Number.isFinite(khr) || khr <= 0 || exchangeRateKhr <= 0) return 0;
  return Math.round((khr * 100) / exchangeRateKhr);
}

/** Returns the default variant for a product, or the first variant if none is flagged default. */
export function getDefaultVariant(
  product: BranchMenuItem,
): ProductVariantItem | null {
  if (product.variants.length === 0) return null;
  return product.variants.find((v) => v.isDefault) ?? product.variants[0] ?? null;
}

/** Returns the option identifier for a modifier option. */
export function getModifierOptionKey(option: ModifierOptionItem): string {
  return option.id ?? option.nameEn;
}
