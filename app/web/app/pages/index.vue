<script setup lang="ts">
import type { ApiResponse } from '~/types/auth';
import type { CustomerItem } from '~/types/customer';
import {
  formatCentsKhr,
  formatCentsUsd,
  type BranchMenuItem,
  type BranchMenuResponse,
  type ProductVariantItem,
} from '~/types/menu';
import {
  buildCartItemKey,
  computeLineTotalCents,
  computeTaxCents,
  isCustomizableProduct,
  type PosCartItem,
  type PosOrderType,
  type PosPaymentMethod,
  type PosPreviewReceipt,
  type PosSelectedModifier,
} from '~/types/pos';
import { buildCustomerDisplayPayload } from '~/packages/customer-display';

definePageMeta({
  middleware: [
    async () => {
      const { token, user, fetchMe } = useAuth();
      if (!token.value) {
        return navigateTo('/login', { replace: true });
      }
      if (!user.value) {
        await fetchMe();
      }
      if (!user.value) {
        return navigateTo('/login', { replace: true });
      }
    },
  ],
});

const api = useApi();
const toast = useToast();
const { user, isAdmin, hasPermission } = useAuth();
const { activeBranch, loadBranches } = useActiveBranch();
const { currentShift, fetchCurrentShift } = useCurrentShift();
const { t, locale } = useI18n();
const customerDisplay = useCustomerDisplay();

const loading = ref(true);
const menuData = ref<BranchMenuResponse | null>(null);
const selectedCategoryId = ref('');
const searchQuery = ref('');
const onlyAvailable = ref(false);

// Local frontend POS order state (no backend order API wired yet)
const cartItems = ref<PosCartItem[]>([]);
const orderType = ref<PosOrderType>('DINE_IN');
const paymentMethod = ref<PosPaymentMethod>('CASH');
const walkInCustomer = ref<CustomerItem | null>(null);
const selectedCustomer = ref<CustomerItem | null>(null);
const customerName = computed(() => selectedCustomer.value?.name ?? '');

// Modals & responsive drawer state
const customizeOpen = ref(false);
const customizeProduct = ref<BranchMenuItem | null>(null);
const editingCartItem = ref<PosCartItem | null>(null);
const checkoutOpen = ref(false);
const openShiftModalOpen = ref(false);
const customerModalOpen = ref(false);
const mobileCartOpen = ref(false);
const customerDisplayModalOpen = ref(false);
const completedReceipt = ref<PosPreviewReceipt | null>(null);

const exchangeRateKhr = computed(
  () => menuData.value?.branch.exchangeRateKhr ?? 4100,
);

const taxRateBps = computed(() => menuData.value?.branch.taxRateBps ?? 0);

const cartTotalCount = computed(() =>
  cartItems.value.reduce((sum, item) => sum + item.quantity, 0),
);

const cartTotalCents = computed(() => {
  const subtotal = cartItems.value.reduce(
    (sum, item) => sum + computeLineTotalCents(item),
    0,
  );
  return subtotal + computeTaxCents(subtotal, taxRateBps.value);
});

const allItems = computed(() => menuData.value?.items ?? []);

const categories = computed(() => menuData.value?.categories ?? []);

const categoryCounts = computed<Record<string, number>>(() => {
  const counts: Record<string, number> = {};
  for (const item of allItems.value) {
    counts[item.categoryId] = (counts[item.categoryId] ?? 0) + 1;
  }
  return counts;
});

const cartQtyByProduct = computed<Record<string, number>>(() => {
  const map: Record<string, number> = {};
  for (const item of cartItems.value) {
    map[item.product.id] = (map[item.product.id] ?? 0) + item.quantity;
  }
  return map;
});

const filteredItems = computed(() => {
  const term = searchQuery.value.trim().toLowerCase();
  return allItems.value.filter((item) => {
    if (
      selectedCategoryId.value &&
      item.categoryId !== selectedCategoryId.value
    ) {
      return false;
    }
    if (onlyAvailable.value && (!item.isAvailable || item.outOfStock)) {
      return false;
    }
    if (!term) return true;
    return (
      item.nameEn.toLowerCase().includes(term) ||
      (item.nameKm?.toLowerCase().includes(term) ?? false)
    );
  });
});

/** Returns the localized display name for a product. */
function getProductName(product: BranchMenuItem): string {
  return locale.value === 'km' && product.nameKm
    ? product.nameKm
    : product.nameEn;
}

/** Handles clicking a drink card: quick-adds simple items or opens the customize modal. */
function handleSelectProduct(product: BranchMenuItem) {
  if (!product.isAvailable || product.outOfStock) return;

  if (!isCustomizableProduct(product)) {
    upsertCartItem({
      product,
      variant: null,
      modifiers: [],
      quantity: 1,
      note: '',
    });
    return;
  }

  editingCartItem.value = null;
  customizeProduct.value = product;
  customizeOpen.value = true;
}

/** Opens the customize modal pre-filled with an existing cart line item. */
function handleEditCartItem(item: PosCartItem) {
  mobileCartOpen.value = false;
  editingCartItem.value = item;
  customizeProduct.value = item.product;
  customizeOpen.value = true;
}

/** Opens the checkout modal after ensuring the cashier has an open shift. */
function handleOpenCheckout() {
  if (cartItems.value.length === 0) return;
  mobileCartOpen.value = false;
  if (!currentShift.value) {
    toast.warning(t('pos.openShiftRequired'));
    openShiftModalOpen.value = true;
    return;
  }
  checkoutOpen.value = true;
}

/** Proceeds to checkout right after the cashier opens a shift in ShiftsOpenShiftModal. */
function handleShiftOpened() {
  openShiftModalOpen.value = false;
  if (cartItems.value.length > 0) {
    checkoutOpen.value = true;
  }
}

/** Adds or updates a customized drink in the local POS order ticket. */
function upsertCartItem(payload: {
  product: BranchMenuItem;
  variant: ProductVariantItem | null;
  modifiers: PosSelectedModifier[];
  quantity: number;
  note: string;
  editingKey?: string;
}) {
  const nextKey = buildCartItemKey(
    payload.product.id,
    payload.variant,
    payload.modifiers,
    payload.note,
  );

  if (payload.editingKey) {
    const oldIndex = cartItems.value.findIndex(
      (i) => i.key === payload.editingKey,
    );
    if (oldIndex !== -1) {
      const existingSameKeyIndex = cartItems.value.findIndex(
        (i) => i.key === nextKey && i.key !== payload.editingKey,
      );
      if (existingSameKeyIndex !== -1) {
        const target = cartItems.value[existingSameKeyIndex];
        if (target) {
          target.quantity += payload.quantity;
        }
        cartItems.value.splice(oldIndex, 1);
      } else {
        cartItems.value[oldIndex] = {
          key: nextKey,
          product: payload.product,
          variant: payload.variant,
          modifiers: payload.modifiers,
          quantity: payload.quantity,
          note: payload.note,
        };
      }
      toast.success(
        t('pos.updatedOrderItem', { name: getProductName(payload.product) }),
      );
    }
  } else {
    const existing = cartItems.value.find((i) => i.key === nextKey);
    if (existing) {
      existing.quantity += payload.quantity;
    } else {
      cartItems.value.push({
        key: nextKey,
        product: payload.product,
        variant: payload.variant,
        modifiers: payload.modifiers,
        quantity: payload.quantity,
        note: payload.note,
      });
    }
    toast.success(
      t('pos.addedToOrder', { name: getProductName(payload.product) }),
    );
  }

  customizeOpen.value = false;
  editingCartItem.value = null;
}

/** Increments the quantity of a cart line item by 1. */
function incrementItem(key: string) {
  const item = cartItems.value.find((i) => i.key === key);
  if (item) item.quantity += 1;
}

/** Decrements a cart line item quantity, removing it if it reaches 0. */
function decrementItem(key: string) {
  const index = cartItems.value.findIndex((i) => i.key === key);
  if (index === -1) return;
  const item = cartItems.value[index];
  if (!item) return;
  if (item.quantity <= 1) {
    cartItems.value.splice(index, 1);
  } else {
    item.quantity -= 1;
  }
}

/** Removes a line item from the local POS cart. */
function removeItem(key: string) {
  cartItems.value = cartItems.value.filter((i) => i.key !== key);
}

/** Clears the local POS order state for a fresh ticket. */
function resetOrder() {
  cartItems.value = [];
  selectedCustomer.value = walkInCustomer.value;
  orderType.value = 'DINE_IN';
  completedReceipt.value = null;
  checkoutOpen.value = false;
  mobileCartOpen.value = false;
}

/** Pushes the current POS cart or completed receipt snapshot to the optional customer display. */
function syncCustomerDisplay() {
  const payload = buildCustomerDisplayPayload({
    items: cartItems.value,
    branchName:
      menuData.value?.branch.name ?? activeBranch.value?.name ?? t('common.appName'),
    orderType: orderType.value,
    paymentMethod: paymentMethod.value,
    customerName: customerName.value,
    exchangeRateKhr: exchangeRateKhr.value,
    taxRateBps: taxRateBps.value,
    checkoutOpen: checkoutOpen.value,
    completedReceipt: completedReceipt.value,
  });
  void customerDisplay.publish(payload);
}

/** Handles payment completion so the customer tablet shows the Thank You screen. */
function handleReceiptReady(receipt: PosPreviewReceipt) {
  completedReceipt.value = receipt;
  syncCustomerDisplay();
}

/** Enables the optional customer display for the active branch. */
async function handleEnableCustomerDisplay() {
  try {
    await customerDisplay.enable(activeBranch.value?.id);
    syncCustomerDisplay();
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  }
}

/** Disables the optional customer display and disconnects paired tablets. */
async function handleDisableCustomerDisplay() {
  try {
    await customerDisplay.disable();
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  }
}

/** Generates a fresh pairing code for the optional customer display. */
async function handleRegenerateCustomerDisplay() {
  try {
    await customerDisplay.disable();
    await customerDisplay.enable(activeBranch.value?.id);
    syncCustomerDisplay();
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  }
}

/** Loads the active branch coffee menu catalog from the API. */
async function loadPosMenu() {
  const branchId = activeBranch.value?.id;
  if (!branchId) {
    menuData.value = null;
    loading.value = false;
    return;
  }

  loading.value = true;
  try {
    const res = await api<ApiResponse<BranchMenuResponse>>(
      `/branches/${branchId}/menu`,
      { query: { includeInactive: 'false' } },
    );
    menuData.value = res.data;
    if (
      selectedCategoryId.value &&
      !res.data.categories.some((c) => c.id === selectedCategoryId.value)
    ) {
      selectedCategoryId.value = '';
    }
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    loading.value = false;
  }
}

watch(
  () => activeBranch.value?.id,
  (branchId, prevBranchId) => {
    if (prevBranchId && branchId !== prevBranchId) {
      resetOrder();
    }
    if (branchId) {
      void loadPosMenu();
      void customerDisplay.restoreForBranch(branchId);
    } else {
      menuData.value = null;
      loading.value = false;
    }
  },
);

watch(
  [
    cartItems,
    orderType,
    paymentMethod,
    customerName,
    checkoutOpen,
    exchangeRateKhr,
    taxRateBps,
    () => menuData.value?.branch.name,
  ],
  () => {
    if (cartItems.value.length > 0 && completedReceipt.value && !checkoutOpen.value) {
      completedReceipt.value = null;
    }
    syncCustomerDisplay();
  },
  { deep: true },
);

/** Loads the default Walk-In customer so new POS orders start with it selected. */
async function loadWalkInCustomer() {
  if (!hasPermission('customer:read')) return;
  try {
    const res = await api<ApiResponse<CustomerItem>>('/customers/walk-in');
    walkInCustomer.value = res.data;
    if (!selectedCustomer.value) {
      selectedCustomer.value = res.data;
    }
  } catch {
    // Keep graceful fallback label when Walk-In customer cannot be fetched.
  }
}

onMounted(async () => {
  await loadBranches();
  await Promise.all([
    loadPosMenu(),
    loadWalkInCustomer(),
    fetchCurrentShift(activeBranch.value?.id),
  ]);
  if (activeBranch.value?.id) {
    await customerDisplay.restoreForBranch(activeBranch.value.id);
    syncCustomerDisplay();
  }
});

onBeforeUnmount(() => {
  customerDisplay.stopStatusPolling();
});
</script>

<template>
  <div
    class="min-h-dvh lg:h-screen lg:overflow-hidden flex flex-col bg-base-200/70 overflow-x-clip"
  >
    <!-- POS Terminal Top Bar -->
    <header
      class="navbar h-14 sm:h-16 min-h-14 sm:min-h-16 bg-base-100 border-b border-base-300 px-3 sm:px-4 lg:px-5 sticky top-0 z-20 shrink-0 gap-2"
    >
      <div class="flex-1 flex items-center gap-2.5 sm:gap-3 min-w-0">
        <div
          class="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-content shadow-xs"
        >
          <i class="fa-solid fa-mug-hot text-xs sm:text-sm" />
        </div>
        <div class="leading-tight truncate">
          <div class="flex items-center gap-2">
            <h1 class="text-sm font-bold text-base-content truncate">
              {{ t('common.appName') }}
            </h1>
            <UiBadge variant="primary" size="xs" class="hidden md:inline-flex">
              {{ t('pos.terminalTitle') }}
            </UiBadge>
          </div>
          <p class="text-[11px] text-base-content/60 truncate hidden md:block">
            {{ t('home.subtitle') }}
          </p>
        </div>
      </div>

      <div class="flex-none flex items-center gap-1 sm:gap-2">
        <AdminBranchSwitcher />
        <UiButton
          v-if="hasPermission('order:read')"
          to="/admin/orders"
          variant="ghost"
          size="sm"
          icon="fa-solid fa-receipt text-xs"
          class="hidden sm:inline-flex rounded-xl"
        >
          {{ t('admin.orders') }}
        </UiButton>
        <UiButton
          v-if="customerDisplay.isFeatureEnabled.value"
          variant="ghost"
          size="sm"
          class="rounded-xl px-2 sm:px-3 gap-1.5"
          :class="
            customerDisplay.isEnabled.value
              ? 'bg-primary/10 text-primary hover:bg-primary/15'
              : ''
          "
          :aria-label="t('customerDisplay.buttonLabel')"
          @click="customerDisplayModalOpen = true"
        >
          <span class="relative inline-flex items-center">
            <i class="fa-solid fa-tablet-screen-button text-xs" />
            <span
              v-if="customerDisplay.isEnabled.value"
              class="absolute -top-1 -right-1.5 h-2 w-2 rounded-full"
              :class="
                customerDisplay.connectedCount.value > 0
                  ? 'bg-success'
                  : 'bg-warning'
              "
            />
          </span>
          <span class="hidden xl:inline text-xs font-semibold">
            {{ t('customerDisplay.buttonLabel') }}
          </span>
        </UiButton>
        <div class="hidden sm:flex items-center">
          <ShiftsShiftStatusBadge />
        </div>
        <UiThemeSwitcher />
        <UiLanguageSwitcher />
        <UiButton
          v-if="isAdmin"
          to="/admin"
          variant="ghost"
          size="sm"
          class="rounded-xl px-2 sm:px-3"
          :aria-label="t('auth.adminDashboard')"
        >
          <i class="fa-solid fa-gauge-high text-xs" />
          <span class="hidden md:inline">{{ t('auth.adminDashboard') }}</span>
        </UiButton>
        <AuthUserMenu />
      </div>
    </header>

    <!-- POS Split Workspace -->
    <main class="flex-1 min-h-0 flex flex-col lg:flex-row lg:overflow-hidden">
      <!-- Left Pane: Coffee Menu Catalog -->
      <section class="flex-1 min-w-0 flex flex-col min-h-0">
        <!-- Search, Availability Toggle & Rate Toolbar -->
        <div
          class="flex flex-wrap items-center justify-between gap-2 sm:gap-2.5 px-3 sm:px-4 lg:px-5 py-2.5 sm:py-3 bg-base-100/90 border-b border-base-300/70 shrink-0"
        >
          <div class="w-full sm:w-72 md:w-80">
            <FormSearchInput
              v-model="searchQuery"
              size="sm"
              input-class="rounded-xl"
              :placeholder="t('pos.searchPlaceholder')"
            />
          </div>

          <div class="flex items-center justify-between sm:justify-end gap-2 sm:gap-2.5 flex-wrap w-full sm:w-auto">
            <div class="flex items-center gap-2">
              <label
                class="inline-flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl bg-base-200/70 text-xs font-medium text-base-content/80 cursor-pointer select-none"
              >
                <input
                  v-model="onlyAvailable"
                  type="checkbox"
                  class="toggle toggle-xs toggle-primary"
                />
                <span>{{ t('menu.showingAvailableOnly') }}</span>
              </label>

              <span
                v-if="menuData"
                class="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-base-200/70 text-[11px] font-medium text-base-content/70"
              >
                <i class="fa-solid fa-coins text-[10px] text-primary" />
                {{
                  t('pos.exchangeRate', {
                    rate: exchangeRateKhr.toLocaleString('en-US'),
                  })
                }}
              </span>
            </div>

            <div class="flex items-center gap-2">
              <span
                v-if="!loading && activeBranch"
                class="text-xs font-medium text-base-content/60"
              >
                {{ t('pos.itemsCount', { count: filteredItems.length }) }}
              </span>

              <UiButton
                variant="ghost"
                size="xs"
                class="rounded-lg"
                :loading="loading"
                :aria-label="t('pos.refreshMenu')"
                icon="fa-solid fa-rotate text-xs"
                @click="loadPosMenu"
              />
            </div>
          </div>
        </div>

        <!-- Category Filter Bar -->
        <PosCategoryBar
          v-if="activeBranch && categories.length > 0"
          v-model="selectedCategoryId"
          :categories="categories"
          :total-count="allItems.length"
          :category-counts="categoryCounts"
        />

        <!-- Coffee Menu Product Grid -->
        <div
          class="flex-1 min-h-0 overflow-y-auto scrollbar-thin p-3 sm:p-4 lg:p-5 pb-24 lg:pb-5"
        >
          <!-- Loading Skeletons -->
          <div
            v-if="loading"
            class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5 sm:gap-3.5"
          >
            <div
              v-for="n in 10"
              :key="n"
              class="rounded-2xl bg-base-100 border border-base-300/70 overflow-hidden animate-pulse"
            >
              <div class="aspect-[4/3] w-full bg-base-300/60" />
              <div class="p-3 space-y-2.5">
                <div class="h-3.5 w-3/4 rounded bg-base-300/70" />
                <div class="h-2.5 w-1/2 rounded bg-base-300/50" />
                <div class="pt-2 border-t border-base-200 flex justify-between">
                  <div class="h-4 w-14 rounded bg-base-300/70" />
                  <div class="h-4 w-12 rounded bg-base-300/50" />
                </div>
              </div>
            </div>
          </div>

          <!-- No Active Branch Selected -->
          <div
            v-else-if="!activeBranch"
            class="h-full min-h-[18rem] flex flex-col items-center justify-center text-center px-6"
          >
            <div
              class="flex h-16 w-16 items-center justify-center rounded-2xl bg-base-100 border border-base-300/80 text-primary/60 mb-3 shadow-xs"
            >
              <i class="fa-solid fa-store text-2xl" />
            </div>
            <h2 class="text-base font-bold text-base-content">
              {{ t('pos.emptyBranchTitle') }}
            </h2>
            <p class="text-xs text-base-content/60 mt-1 max-w-sm">
              {{ t('pos.emptyBranchDesc') }}
            </p>
          </div>

          <!-- Empty Menu / Filter Result -->
          <div
            v-else-if="filteredItems.length === 0"
            class="h-full min-h-[18rem] flex flex-col items-center justify-center text-center px-6"
          >
            <div
              class="flex h-16 w-16 items-center justify-center rounded-2xl bg-base-100 border border-base-300/80 text-base-content/35 mb-3 shadow-xs"
            >
              <i class="fa-solid fa-mug-saucer text-2xl" />
            </div>
            <h2 class="text-base font-bold text-base-content">
              {{ t('pos.emptyMenuTitle') }}
            </h2>
            <p class="text-xs text-base-content/60 mt-1 max-w-sm">
              {{ t('pos.emptyMenuDesc') }}
            </p>
            <div v-if="isAdmin && allItems.length === 0" class="mt-4">
              <UiButton
                to="/admin/products"
                size="sm"
                class="rounded-xl"
                icon="fa-solid fa-plus text-xs"
              >
                {{ t('menu.addProduct') }}
              </UiButton>
            </div>
          </div>

          <!-- Product Cards Grid -->
          <div
            v-else
            class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5 sm:gap-3.5"
          >
            <PosProductCard
              v-for="item in filteredItems"
              :key="item.id"
              :item="item"
              :exchange-rate-khr="exchangeRateKhr"
              :cart-qty="cartQtyByProduct[item.id] ?? 0"
              @select="handleSelectProduct"
            />
          </div>
        </div>
      </section>

      <!-- Desktop / Landscape Tablet Right Pane: Docked Order Ticket -->
      <div class="hidden lg:flex h-full min-h-0">
        <PosOrderPanel
          v-model:order-type="orderType"
          v-model:payment-method="paymentMethod"
          :selected-customer="selectedCustomer"
          :items="cartItems"
          :branch-name="menuData?.branch.name ?? activeBranch?.name"
          :exchange-rate-khr="exchangeRateKhr"
          :tax-rate-bps="taxRateBps"
          @select-customer="customerModalOpen = true"
          @increment="incrementItem"
          @decrement="decrementItem"
          @remove="removeItem"
          @edit="handleEditCartItem"
          @clear="resetOrder"
          @checkout="handleOpenCheckout"
        />
      </div>
    </main>

    <!-- Mobile & Portrait Tablet Floating Order Bar -->
    <div
      class="lg:hidden fixed inset-x-0 bottom-0 z-30 p-3 bg-base-100/95 backdrop-blur-md border-t border-base-300 shadow-lg"
    >
      <div class="flex items-center justify-between gap-3">
        <button
          type="button"
          class="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
          @click="mobileCartOpen = true"
        >
          <span
            class="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
          >
            <i class="fa-solid fa-receipt text-base" />
            <span
              v-if="cartTotalCount > 0"
              class="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-primary text-primary-content text-[10px] font-extrabold flex items-center justify-center shadow-xs"
            >
              {{ cartTotalCount }}
            </span>
          </span>
          <div class="min-w-0">
            <p class="text-sm font-extrabold text-primary leading-tight">
              {{ formatCentsUsd(cartTotalCents) }}
            </p>
            <p class="text-[11px] text-base-content/60 truncate">
              {{ formatCentsKhr(cartTotalCents, exchangeRateKhr) }}
            </p>
          </div>
        </button>

        <div class="flex items-center gap-2 shrink-0">
          <UiButton
            variant="primary"
            size="sm"
            class="rounded-xl h-10 px-4 font-bold"
            icon="fa-solid fa-bag-shopping text-xs"
            @click="mobileCartOpen = true"
          >
            {{ t('pos.viewOrder') }}
            <span v-if="cartTotalCount > 0">({{ cartTotalCount }})</span>
          </UiButton>
        </div>
      </div>
    </div>

    <!-- Mobile & Portrait Tablet Slide-Over Order Drawer -->
    <div
      v-if="mobileCartOpen"
      class="lg:hidden fixed inset-0 z-40 flex justify-end"
    >
      <button
        type="button"
        class="fixed inset-0 bg-neutral/50 backdrop-blur-[1px]"
        :aria-label="t('common.close')"
        @click="mobileCartOpen = false"
      />
      <div
        class="relative z-10 w-full max-w-md h-full bg-base-100 shadow-2xl flex flex-col"
      >
        <PosOrderPanel
          v-model:order-type="orderType"
          v-model:payment-method="paymentMethod"
          :selected-customer="selectedCustomer"
          :items="cartItems"
          :branch-name="menuData?.branch.name ?? activeBranch?.name"
          :exchange-rate-khr="exchangeRateKhr"
          :tax-rate-bps="taxRateBps"
          show-close-button
          @select-customer="customerModalOpen = true"
          @increment="incrementItem"
          @decrement="decrementItem"
          @remove="removeItem"
          @edit="handleEditCartItem"
          @clear="resetOrder"
          @checkout="handleOpenCheckout"
          @close="mobileCartOpen = false"
        />
      </div>
    </div>

    <!-- Drink Customize Modal -->
    <PosCustomizeModal
      :open="customizeOpen"
      :product="customizeProduct"
      :editing-item="editingCartItem"
      :exchange-rate-khr="exchangeRateKhr"
      @close="customizeOpen = false"
      @confirm="upsertCartItem"
    />

    <!-- Checkout & Receipt Modal -->
    <PosCheckoutModal
      :open="checkoutOpen"
      :items="cartItems"
      :order-type="orderType"
      :payment-method="paymentMethod"
      :customer-id="selectedCustomer?.id"
      :customer-name="customerName"
      :branch-id="activeBranch?.id"
      :branch-name="menuData?.branch.name ?? activeBranch?.name ?? t('common.appName')"
      :cashier-name="user?.name ?? ''"
      :exchange-rate-khr="exchangeRateKhr"
      :tax-rate-bps="taxRateBps"
      @close="checkoutOpen = false"
      @receipt-ready="handleReceiptReady"
      @completed="resetOrder"
    />

    <!-- Open Shift Prompt (reuses shared shift modal when cashier has no open shift) -->
    <ShiftsOpenShiftModal
      :open="openShiftModalOpen"
      @close="openShiftModalOpen = false"
      @opened="handleShiftOpened"
    />

    <!-- Customer Picker Modal -->
    <PosCustomerSelectModal
      :open="customerModalOpen"
      :selected-customer-id="selectedCustomer?.id"
      :branch-id="activeBranch?.id"
      @close="customerModalOpen = false"
      @select="selectedCustomer = $event"
    />

    <!-- Optional Customer Screen (Tablet) Pairing Modal -->
    <PosCustomerDisplayModal
      v-if="customerDisplay.isFeatureEnabled.value"
      :open="customerDisplayModalOpen"
      :is-enabled="customerDisplay.isEnabled.value"
      :busy="customerDisplay.busy.value"
      :session="customerDisplay.session.value"
      :connected-count="customerDisplay.connectedCount.value"
      :pairing-url="customerDisplay.pairingUrl.value"
      @close="customerDisplayModalOpen = false"
      @enable="handleEnableCustomerDisplay"
      @disable="handleDisableCustomerDisplay"
      @regenerate="handleRegenerateCustomerDisplay"
      @open-preview="customerDisplay.openDisplayWindow()"
    />
  </div>
</template>
