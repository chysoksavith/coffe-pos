export interface CategoryItem {
  id: string;
  nameEn: string;
  nameKm: string | null;
  icon: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: {
    products: number;
  };
}

export interface ModifierOptionItem {
  id?: string;
  nameEn: string;
  nameKm: string | null;
  priceDeltaCents: number;
  sortOrder: number;
  isActive: boolean;
}

export interface ModifierGroupItem {
  id: string;
  nameEn: string;
  nameKm: string | null;
  isRequired: boolean;
  minSelect: number;
  maxSelect: number;
  sortOrder: number;
  isActive: boolean;
  options: ModifierOptionItem[];
  _count?: {
    products: number;
  };
}

export interface ProductVariantItem {
  id?: string;
  nameEn: string;
  nameKm: string | null;
  priceDeltaCents: number;
  isDefault: boolean;
  sortOrder: number;
}

export interface ProductModifierGroupLink {
  productId: string;
  groupId: string;
  sortOrder: number;
  group: ModifierGroupItem;
}

export interface ProductItem {
  id: string;
  sku: string;
  nameEn: string;
  nameKm: string | null;
  description: string | null;
  imageUrl: string | null;
  basePriceCents: number;
  categoryId: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  category: {
    id: string;
    nameEn: string;
    nameKm: string | null;
    icon: string | null;
  };
  variants: ProductVariantItem[];
  modifierGroups: ProductModifierGroupLink[];
}

export interface BranchMenuItem extends ProductItem {
  isAvailable: boolean;
  outOfStock: boolean;
  priceCentsOverride: number | null;
  effectivePriceCents: number;
  hasOverride: boolean;
}

export interface BranchMenuResponse {
  branch: {
    id: string;
    code: string;
    name: string;
    currency: string;
    exchangeRateKhr: number;
    taxRateBps: number;
  };
  categories: Pick<
    CategoryItem,
    'id' | 'nameEn' | 'nameKm' | 'icon' | 'sortOrder' | 'isActive'
  >[];
  items: BranchMenuItem[];
}

/** Formats integer USD cents (e.g. 250) into a display string (e.g. $2.50). */
export function formatCentsUsd(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}$${(abs / 100).toFixed(2)}`;
}

/** Converts integer USD cents to rounded KHR riel display string using the branch exchange rate. */
export function formatCentsKhr(cents: number, exchangeRateKhr: number): string {
  const riel = Math.round((cents * exchangeRateKhr) / 100);
  return `${riel.toLocaleString('en-US')} ៛`;
}

/** Formats a signed price delta in cents (e.g. +$0.50 or Free). */
export function formatDeltaCents(cents: number): string {
  if (cents === 0) return '$0.00';
  return `${cents > 0 ? '+' : ''}${formatCentsUsd(cents)}`;
}

/** Converts a decimal dollar input string (e.g. "2.50") to exact integer cents. */
export function dollarsToCents(input: string | number): number {
  const parsed = Number(input);
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(parsed * 100);
}

/** Resolves a stored product image path (/uploads/...) against the API origin. */
export function resolveUploadUrl(
  imageUrl: string | null | undefined,
  apiBase: string,
): string | null {
  if (!imageUrl) return null;
  if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
    return imageUrl;
  }
  const origin = apiBase.replace(/\/api\/v1\/?$/, '');
  return `${origin}${imageUrl.startsWith('/') ? '' : '/'}${imageUrl}`;
}
