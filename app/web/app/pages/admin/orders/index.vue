<script setup lang="ts">
import type { ApiResponse, PaginationMeta } from '~/types/auth';
import { formatCentsKhr, formatCentsUsd } from '~/types/menu';
import type { OrderRecord, OrderStatus } from '~/types/order';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
  permission: 'order:read',
});

const api = useApi();
const toast = useToast();
const { hasPermission } = useAuth();
const { activeBranch } = useActiveBranch();
const { t, locale } = useI18n();

const canVoid = computed(() => hasPermission('order:void'));

const loading = ref(true);
const orders = ref<OrderRecord[]>([]);
const meta = ref<PaginationMeta | null>(null);
const search = ref('');
const statusFilter = ref('');
const page = ref(1);

const selectedOrder = ref<OrderRecord | null>(null);
const voidTarget = ref<OrderRecord | null>(null);
const voidMode = ref<'VOIDED' | 'REFUNDED'>('VOIDED');
const voidReason = ref('');
const voidSubmitting = ref(false);

let searchTimer: ReturnType<typeof setTimeout> | null = null;

watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    page.value = 1;
    void loadOrders();
  }, 300);
});

watch(
  () => activeBranch.value?.id,
  () => {
    page.value = 1;
    void loadOrders();
  },
);

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer);
});

const statusOptions = computed(() => [
  { label: t('admin.allStatuses'), value: '' },
  { label: t('orders.statusCompleted'), value: 'COMPLETED' },
  { label: t('orders.statusVoided'), value: 'VOIDED' },
  { label: t('orders.statusRefunded'), value: 'REFUNDED' },
]);

/** Returns DaisyUI badge variant for an order status. */
function getStatusVariant(status: OrderStatus) {
  if (status === 'COMPLETED') return 'success';
  if (status === 'VOIDED') return 'error';
  return 'warning';
}

/** Returns localized label for an order status. */
function getStatusLabel(status: OrderStatus): string {
  if (status === 'COMPLETED') return t('orders.statusCompleted');
  if (status === 'VOIDED') return t('orders.statusVoided');
  return t('orders.statusRefunded');
}

/** Returns localized label for a payment method. */
function getPaymentLabel(method?: string): string {
  if (method === 'CASH') return t('pos.payCash');
  if (method === 'KHQR') return t('pos.payKhqr');
  if (method === 'CARD') return t('pos.payCard');
  return '—';
}

/** Returns localized display name for an order item or modifier. */
function getLocalizedName(entry: { nameEn: string; nameKm: string | null }) {
  return locale.value === 'km' && entry.nameKm ? entry.nameKm : entry.nameEn;
}

/** Fetches paginated branch-scoped orders. */
async function loadOrders() {
  loading.value = true;
  try {
    const res = await api<ApiResponse<OrderRecord[]>>('/orders', {
      query: {
        page: page.value,
        limit: 20,
        ...(activeBranch.value?.id ? { branchId: activeBranch.value.id } : {}),
        ...(search.value.trim() ? { search: search.value.trim() } : {}),
        ...(statusFilter.value ? { status: statusFilter.value } : {}),
      },
    });
    orders.value = res.data ?? [];
    meta.value = res.meta ?? null;
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    loading.value = false;
  }
}

/** Opens the void or refund confirmation modal for a completed order. */
function openVoidModal(order: OrderRecord, mode: 'VOIDED' | 'REFUNDED') {
  voidTarget.value = order;
  voidMode.value = mode;
  voidReason.value = '';
}

/** Submits a void or refund request for the selected order. */
async function handleConfirmVoidOrRefund() {
  if (!voidTarget.value || !voidReason.value.trim() || voidSubmitting.value) {
    return;
  }

  voidSubmitting.value = true;
  try {
    const action = voidMode.value === 'REFUNDED' ? 'refund' : 'void';
    const res = await api<ApiResponse<OrderRecord>>(
      `/orders/${voidTarget.value.id}/${action}`,
      {
        method: 'POST',
        body: { reason: voidReason.value.trim() },
      },
    );
    toast.success(
      voidMode.value === 'REFUNDED'
        ? t('orders.refundSuccess')
        : t('orders.voidSuccess'),
    );
    if (selectedOrder.value?.id === res.data.id) {
      selectedOrder.value = res.data;
    }
    voidTarget.value = null;
    voidReason.value = '';
    await loadOrders();
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    voidSubmitting.value = false;
  }
}

onMounted(() => {
  void loadOrders();
});
</script>

<template>
  <div class="w-full space-y-5">
    <!-- Header -->
    <div
      class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
    >
      <div>
        <h1 class="text-2xl font-bold text-base-content">
          {{ t('admin.orders') }}
        </h1>
        <p class="text-sm text-base-content/65 mt-0.5">
          {{ t('orders.subtitle') }}
        </p>
      </div>

      <UiButton
        to="/"
        variant="primary"
        size="sm"
        icon="fa-solid fa-cash-register text-xs"
      >
        {{ t('pos.terminalTitle') }}
      </UiButton>
    </div>

    <!-- Filters -->
    <div
      class="flex flex-wrap items-center gap-3 rounded-2xl bg-base-100 border border-base-300/80 p-3.5"
    >
      <div class="flex-1 min-w-[220px]">
        <FormSearchInput
          v-model="search"
          :placeholder="t('orders.searchPlaceholder')"
        />
      </div>

      <div class="w-48">
        <FormSelect
          v-model="statusFilter"
          :options="statusOptions"
          :searchable="false"
          size="sm"
          clearable
          @update:model-value="
            page = 1;
            void loadOrders();
          "
        />
      </div>
    </div>

    <!-- Table -->
    <div
      class="rounded-2xl bg-base-100 border border-base-300/80 overflow-x-auto"
    >
      <div v-if="loading" class="p-4 space-y-2.5">
        <div
          v-for="n in 5"
          :key="n"
          class="h-14 rounded-xl bg-base-200/70 animate-pulse"
        />
      </div>

      <div
        v-else-if="orders.length === 0"
        class="py-12 text-center text-sm text-base-content/60"
      >
        {{ t('orders.empty') }}
      </div>

      <table v-else class="table table-sm w-full">
          <thead>
            <tr class="text-xs uppercase text-base-content/60">
              <th>{{ t('orders.orderNumber') }}</th>
              <th>{{ t('orders.customer') }}</th>
              <th>{{ t('orders.type') }}</th>
              <th>{{ t('orders.payment') }}</th>
              <th class="text-right">{{ t('pos.total') }}</th>
              <th>{{ t('common.status') }}</th>
              <th>{{ t('orders.cashier') }}</th>
              <th>{{ t('orders.date') }}</th>
              <th class="text-right">{{ t('common.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="order in orders"
              :key="order.id"
              class="hover:bg-base-200/40"
            >
              <td class="font-mono font-bold text-primary">
                {{ order.orderNumber }}
              </td>
              <td>
                <div class="font-medium text-base-content">
                  {{ order.customerName || t('pos.walkInDefault') }}
                </div>
                <div v-if="order.customer?.phone" class="text-[11px] text-base-content/55">
                  {{ order.customer.phone }}
                </div>
              </td>
              <td>
                <UiBadge variant="ghost" size="xs">
                  {{
                    order.orderType === 'DINE_IN'
                      ? t('pos.dineIn')
                      : t('pos.takeaway')
                  }}
                </UiBadge>
              </td>
              <td class="text-xs font-semibold">
                {{ getPaymentLabel(order.payments[0]?.method) }}
              </td>
              <td class="text-right tabular-nums">
                <div class="font-bold text-base-content">
                  {{ formatCentsUsd(order.totalCents) }}
                </div>
                <div class="text-[11px] text-base-content/55">
                  {{ formatCentsKhr(order.totalCents, order.exchangeRateKhr) }}
                </div>
              </td>
              <td>
                <UiBadge :variant="getStatusVariant(order.status)" size="xs">
                  {{ getStatusLabel(order.status) }}
                </UiBadge>
              </td>
              <td class="text-xs text-base-content/75">
                {{ order.cashier.name }}
              </td>
              <td class="text-xs text-base-content/65 whitespace-nowrap">
                {{ new Date(order.createdAt).toLocaleString() }}
              </td>
              <td class="text-right whitespace-nowrap space-x-1">
                <UiButton
                  variant="ghost"
                  size="xs"
                  icon="fa-regular fa-eye text-xs"
                  @click="selectedOrder = order"
                >
                  {{ t('orders.viewDetails') }}
                </UiButton>
                <UiButton
                  v-if="canVoid && order.status === 'COMPLETED'"
                  variant="ghost"
                  size="xs"
                  class="text-error"
                  icon="fa-solid fa-ban text-xs"
                  @click="openVoidModal(order, 'VOIDED')"
                >
                  {{ t('orders.void') }}
                </UiButton>
              </td>
            </tr>
          </tbody>
        </table>

      <!-- Pagination -->
      <div
        v-if="meta && meta.totalPages > 1"
        class="flex items-center justify-between px-4 py-3 border-t border-base-200 text-xs text-base-content/65"
      >
        <span>
          {{ t('common.pageOf', { page: meta.page, totalPages: meta.totalPages }) }}
        </span>
        <div class="join">
          <button
            type="button"
            class="join-item btn btn-xs"
            :disabled="page <= 1"
            @click="
              page -= 1;
              void loadOrders();
            "
          >
            «
          </button>
          <button
            type="button"
            class="join-item btn btn-xs"
            :disabled="page >= meta.totalPages"
            @click="
              page += 1;
              void loadOrders();
            "
          >
            »
          </button>
        </div>
      </div>
    </div>

    <!-- Order Receipt Detail Modal -->
    <dialog
      class="modal modal-bottom sm:modal-middle"
      :class="{ 'modal-open': Boolean(selectedOrder) }"
    >
      <div
        v-if="selectedOrder"
        class="modal-box max-w-md w-full rounded-t-3xl sm:rounded-3xl bg-base-100 border border-base-300/80"
      >
        <div class="flex items-center justify-between gap-2 pb-3 border-b border-base-200">
          <div>
            <h3 class="text-base font-bold text-base-content font-mono">
              {{ selectedOrder.orderNumber }}
            </h3>
            <p class="text-xs text-base-content/60">
              {{ selectedOrder.branch.name }} ·
              {{ new Date(selectedOrder.createdAt).toLocaleString() }}
            </p>
          </div>
          <UiBadge :variant="getStatusVariant(selectedOrder.status)" size="sm">
            {{ getStatusLabel(selectedOrder.status) }}
          </UiBadge>
        </div>

        <div class="py-4 space-y-3 text-xs">
          <div class="flex justify-between text-base-content/75">
            <span>{{ t('orders.customer') }}</span>
            <span class="font-semibold text-base-content">
              {{ selectedOrder.customerName || t('pos.walkInDefault') }}
            </span>
          </div>
          <div class="flex justify-between text-base-content/75">
            <span>{{ t('orders.cashier') }}</span>
            <span class="font-semibold text-base-content">
              {{ selectedOrder.cashier.name }}
            </span>
          </div>

          <div class="border-t border-dashed border-base-300 pt-3 space-y-2">
            <div
              v-for="item in selectedOrder.items"
              :key="item.id"
              class="flex items-start justify-between gap-2"
            >
              <div class="min-w-0">
                <p class="font-semibold text-base-content">
                  {{ item.quantity }}x
                  {{
                    getLocalizedName({
                      nameEn: item.productNameEn,
                      nameKm: item.productNameKm,
                    })
                  }}
                  <span v-if="item.variantNameEn" class="opacity-70">
                    ({{
                      getLocalizedName({
                        nameEn: item.variantNameEn,
                        nameKm: item.variantNameKm,
                      })
                    }})
                  </span>
                </p>
                <p
                  v-if="item.modifiers.length > 0"
                  class="text-[11px] text-base-content/60"
                >
                  {{
                    item.modifiers
                      .map((m) =>
                        getLocalizedName({ nameEn: m.nameEn, nameKm: m.nameKm }),
                      )
                      .join(', ')
                  }}
                </p>
                <p v-if="item.note" class="text-[11px] italic text-base-content/55">
                  "{{ item.note }}"
                </p>
              </div>
              <span class="font-semibold tabular-nums shrink-0">
                {{ formatCentsUsd(item.lineTotalCents) }}
              </span>
            </div>
          </div>

          <div class="border-t border-dashed border-base-300 pt-3 space-y-1">
            <div class="flex justify-between text-base-content/75">
              <span>{{ t('pos.subtotal') }}</span>
              <span>{{ formatCentsUsd(selectedOrder.subtotalCents) }}</span>
            </div>
            <div
              v-if="selectedOrder.taxCents > 0"
              class="flex justify-between text-base-content/75"
            >
              <span>{{ t('pos.tax') }}</span>
              <span>{{ formatCentsUsd(selectedOrder.taxCents) }}</span>
            </div>
            <div class="flex justify-between text-sm font-extrabold text-primary pt-1">
              <span>{{ t('pos.total') }}</span>
              <span>
                {{ formatCentsUsd(selectedOrder.totalCents) }}
                ({{
                  formatCentsKhr(
                    selectedOrder.totalCents,
                    selectedOrder.exchangeRateKhr,
                  )
                }})
              </span>
            </div>
          </div>

          <div
            v-if="selectedOrder.voidReason"
            class="rounded-xl bg-error/10 text-error p-3 text-xs"
          >
            <p class="font-bold">{{ t('orders.voidReasonLabel') }}</p>
            <p class="mt-0.5">{{ selectedOrder.voidReason }}</p>
          </div>
        </div>

        <div class="modal-action pt-2 border-t border-base-200">
          <UiButton
            v-if="canVoid && selectedOrder.status === 'COMPLETED'"
            variant="ghost"
            size="sm"
            class="text-warning"
            @click="openVoidModal(selectedOrder, 'REFUNDED')"
          >
            {{ t('orders.refund') }}
          </UiButton>
          <UiButton
            v-if="canVoid && selectedOrder.status === 'COMPLETED'"
            variant="ghost"
            size="sm"
            class="text-error"
            @click="openVoidModal(selectedOrder, 'VOIDED')"
          >
            {{ t('orders.void') }}
          </UiButton>
          <UiButton variant="primary" size="sm" @click="selectedOrder = null">
            {{ t('common.close') }}
          </UiButton>
        </div>
      </div>
      <form method="dialog" class="modal-backdrop">
        <button type="button" @click="selectedOrder = null">
          {{ t('common.close') }}
        </button>
      </form>
    </dialog>

    <!-- Void / Refund Reason Modal -->
    <dialog
      class="modal modal-bottom sm:modal-middle"
      :class="{ 'modal-open': Boolean(voidTarget) }"
    >
      <form
        v-if="voidTarget"
        class="modal-box max-w-md w-full rounded-t-3xl sm:rounded-3xl bg-base-100 border border-base-300/80 space-y-4"
        @submit.prevent="handleConfirmVoidOrRefund"
      >
        <h3 class="text-base font-bold text-base-content">
          {{
            voidMode === 'REFUNDED'
              ? t('orders.refundTitle', { orderNumber: voidTarget.orderNumber })
              : t('orders.voidTitle', { orderNumber: voidTarget.orderNumber })
          }}
        </h3>

        <FormInput
          v-model="voidReason"
          :label="t('orders.voidReasonLabel')"
          :placeholder="t('orders.voidReasonPlaceholder')"
          required
        />

        <div class="modal-action">
          <UiButton
            type="button"
            variant="ghost"
            size="sm"
            :disabled="voidSubmitting"
            @click="voidTarget = null"
          >
            {{ t('common.cancel') }}
          </UiButton>
          <UiButton
            type="submit"
            :variant="voidMode === 'REFUNDED' ? 'warning' : 'error'"
            size="sm"
            :loading="voidSubmitting"
            :disabled="!voidReason.trim()"
          >
            {{
              voidMode === 'REFUNDED' ? t('orders.refund') : t('orders.void')
            }}
          </UiButton>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop">
        <button type="button" @click="voidTarget = null">
          {{ t('common.close') }}
        </button>
      </form>
    </dialog>
  </div>
</template>
