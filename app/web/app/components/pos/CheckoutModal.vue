<script setup lang="ts">
import type { ApiResponse } from '~/types/auth';
import {
  dollarsToCents,
  formatCentsKhr,
  formatCentsUsd,
} from '~/types/menu';
import {
  computeLineTotalCents,
  computeTaxCents,
  khrToCents,
  type PosCartItem,
  type PosOrderType,
  type PosPaymentMethod,
  type PosPreviewReceipt,
} from '~/types/pos';

const props = defineProps<{
  open: boolean;
  items: PosCartItem[];
  orderType: PosOrderType;
  paymentMethod: PosPaymentMethod;
  customerId?: string | null;
  customerName: string;
  branchId?: string | null;
  branchName: string;
  cashierName: string;
  exchangeRateKhr: number;
  taxRateBps: number;
}>();

const emit = defineEmits<{
  close: [];
  completed: [];
  'receipt-ready': [receipt: PosPreviewReceipt];
}>();

const api = useApi();
const toast = useToast();
const { t, locale } = useI18n();

const activeMethod = ref<PosPaymentMethod>(props.paymentMethod);
const tenderedUsdInput = ref('');
const tenderedKhrInput = ref('');
const submitting = ref(false);
const previewReceipt = ref<PosPreviewReceipt | null>(null);

const subtotalCents = computed(() =>
  props.items.reduce((sum, item) => sum + computeLineTotalCents(item), 0),
);

const taxCents = computed(() =>
  computeTaxCents(subtotalCents.value, props.taxRateBps),
);

const totalCents = computed(() => subtotalCents.value + taxCents.value);

const tenderedUsdCents = computed(() =>
  Math.max(0, dollarsToCents(tenderedUsdInput.value || 0)),
);

const tenderedKhr = computed(() => {
  const parsed = Number(tenderedKhrInput.value || 0);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
});

const totalReceivedCents = computed(
  () =>
    tenderedUsdCents.value +
    khrToCents(tenderedKhr.value, props.exchangeRateKhr),
);

const balanceDiffCents = computed(
  () => totalReceivedCents.value - totalCents.value,
);

const canComplete = computed(() => {
  if (props.items.length === 0) return false;
  if (activeMethod.value === 'CASH') {
    return totalReceivedCents.value >= totalCents.value;
  }
  return true;
});

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      activeMethod.value = props.paymentMethod;
      previewReceipt.value = null;
      tenderedUsdInput.value = (totalCents.value / 100).toFixed(2);
      tenderedKhrInput.value = '';
    }
  },
);

/** Sets cash received to the exact order total in USD. */
function setExactCash() {
  tenderedUsdInput.value = (totalCents.value / 100).toFixed(2);
  tenderedKhrInput.value = '';
}

/** Sets a quick USD bill amount as the cash received. */
function setQuickUsd(dollars: number) {
  tenderedUsdInput.value = dollars.toFixed(2);
  tenderedKhrInput.value = '';
}

/** Sets a quick KHR bill amount as the cash received. */
function setQuickKhr(riel: number) {
  tenderedUsdInput.value = '';
  tenderedKhrInput.value = String(riel);
}

/** Returns the localized label for a product, variant, or modifier. */
function getLabel(entry: { nameEn: string; nameKm: string | null }): string {
  return locale.value === 'km' && entry.nameKm ? entry.nameKm : entry.nameEn;
}

/** Submits the order to POST /orders and builds the persisted receipt view. */
async function handleCompleteOrder() {
  if (!canComplete.value || submitting.value) return;

  submitting.value = true;
  try {
    const res = await api<
      ApiResponse<{
        id: string;
        orderNumber: string;
        createdAt: string;
        orderType: PosOrderType;
        customerName: string | null;
        subtotalCents: number;
        taxRateBps: number;
        taxCents: number;
        totalCents: number;
        exchangeRateKhr: number;
        payments: Array<{
          method: PosPaymentMethod;
          tenderedUsdCents: number;
          tenderedKhr: number;
          changeCents: number;
        }>;
      }>
    >('/orders', {
      method: 'POST',
      body: {
        ...(props.branchId ? { branchId: props.branchId } : {}),
        ...(props.customerId ? { customerId: props.customerId } : {}),
        orderType: props.orderType,
        items: props.items.map((item) => ({
          productId: item.product.id,
          ...(item.variant?.id ? { variantId: item.variant.id } : {}),
          modifierOptionIds: item.modifiers.map((m) => m.optionId),
          quantity: item.quantity,
          ...(item.note?.trim() ? { note: item.note.trim() } : {}),
        })),
        payment: {
          method: activeMethod.value,
          ...(activeMethod.value === 'CASH'
            ? {
                tenderedUsdCents: tenderedUsdCents.value,
                tenderedKhr: tenderedKhr.value,
              }
            : {}),
        },
      },
    });

    const order = res.data;
    const payment = order.payments[0];
    previewReceipt.value = {
      orderNumber: order.orderNumber,
      createdAt: new Date(order.createdAt).toLocaleString(),
      branchName: props.branchName,
      cashierName: props.cashierName,
      orderType: order.orderType,
      customerName: order.customerName ?? props.customerName.trim(),
      paymentMethod: payment?.method ?? activeMethod.value,
      items: props.items.map((item) => ({ ...item })),
      subtotalCents: order.subtotalCents,
      taxRateBps: order.taxRateBps,
      taxCents: order.taxCents,
      totalCents: order.totalCents,
      exchangeRateKhr: order.exchangeRateKhr,
      tenderedUsdCents: payment?.tenderedUsdCents ?? totalCents.value,
      tenderedKhr: payment?.tenderedKhr ?? 0,
      changeCents: payment?.changeCents ?? 0,
    };
    toast.success(
      t('pos.orderCreatedSuccess', { orderNumber: order.orderNumber }),
    );
    emit('receipt-ready', previewReceipt.value);
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    submitting.value = false;
  }
}

/** Triggers browser print for the preview receipt. */
function handlePrint() {
  if (import.meta.client) {
    window.print();
  }
}

/** Finishes the preview flow and clears the cart for a new order. */
function handleNewOrder() {
  previewReceipt.value = null;
  emit('completed');
}
</script>

<template>
  <dialog
    class="modal modal-bottom sm:modal-middle"
    :class="{ 'modal-open': open }"
  >
    <div
      class="modal-box max-w-md w-full p-0 rounded-t-3xl sm:rounded-3xl overflow-hidden bg-base-100 border border-base-300/80 flex flex-col max-h-[92dvh] sm:max-h-[90vh]"
    >
      <!-- Header -->
      <div
        class="print:hidden flex items-center justify-between gap-2 px-5 py-4 border-b border-base-300/80 shrink-0"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <span
            class="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0"
          >
            <i
              :class="
                previewReceipt
                  ? 'fa-solid fa-receipt'
                  : 'fa-solid fa-cash-register'
              "
              class="text-sm"
            />
          </span>
          <h3 class="text-base font-bold text-base-content truncate">
            {{
              previewReceipt ? t('pos.receiptTitle') : t('pos.checkoutTitle')
            }}
          </h3>
        </div>

        <button
          type="button"
          class="btn btn-ghost btn-sm btn-circle text-base-content/60"
          :aria-label="t('common.close')"
          @click="previewReceipt ? handleNewOrder() : emit('close')"
        >
          <i class="fa-solid fa-xmark" />
        </button>
      </div>

      <!-- STEP 1: Payment Entry -->
      <div
        v-if="!previewReceipt"
        class="flex-1 overflow-y-auto scrollbar-thin p-5 space-y-4"
      >

        <!-- Amount Due Card -->
        <div
          class="rounded-2xl bg-base-200/70 border border-base-300/70 p-4 text-center"
        >
          <p class="text-[11px] font-semibold uppercase tracking-wider text-base-content/55">
            {{ t('pos.total') }}
          </p>
          <p class="text-3xl font-extrabold text-primary mt-1">
            {{ formatCentsUsd(totalCents) }}
          </p>
          <p class="text-sm font-semibold text-base-content/65 mt-0.5">
            {{ formatCentsKhr(totalCents, exchangeRateKhr) }}
          </p>
        </div>

        <!-- Method Switcher -->
        <div class="grid grid-cols-3 gap-2">
          <button
            v-for="method in [
              { id: 'CASH' as const, label: t('pos.payCash'), icon: 'fa-solid fa-money-bill-wave' },
              { id: 'KHQR' as const, label: t('pos.payKhqr'), icon: 'fa-solid fa-qrcode' },
              { id: 'CARD' as const, label: t('pos.payCard'), icon: 'fa-solid fa-credit-card' },
            ]"
            :key="method.id"
            type="button"
            class="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border text-xs font-bold transition-all cursor-pointer"
            :class="
              activeMethod === method.id
                ? 'bg-primary text-primary-content border-primary shadow-xs'
                : 'bg-base-100 border-base-300/80 text-base-content/75 hover:border-base-content/30'
            "
            @click="activeMethod = method.id"
          >
            <i :class="method.icon" class="text-xs" />
            <span>{{ method.label }}</span>
          </button>
        </div>

        <!-- CASH Payment Inputs -->
        <div v-if="activeMethod === 'CASH'" class="space-y-3">
          <div class="grid grid-cols-2 gap-2.5">
            <div class="space-y-1">
              <label class="text-xs font-semibold text-base-content/75 block">
                {{ t('pos.cashReceivedUsd') }}
              </label>
              <input
                v-model="tenderedUsdInput"
                type="number"
                step="0.01"
                min="0"
                class="input input-sm w-full rounded-xl bg-base-100 font-semibold"
                placeholder="0.00"
              />
            </div>

            <div class="space-y-1">
              <label class="text-xs font-semibold text-base-content/75 block">
                {{ t('pos.cashReceivedKhr') }}
              </label>
              <input
                v-model="tenderedKhrInput"
                type="number"
                step="500"
                min="0"
                class="input input-sm w-full rounded-xl bg-base-100 font-semibold"
                placeholder="0"
              />
            </div>
          </div>

          <!-- Quick Cash Presets -->
          <div class="flex flex-wrap gap-1.5">
            <button
              type="button"
              class="btn btn-xs rounded-lg btn-outline border-base-300"
              @click="setExactCash"
            >
              {{ t('pos.exactAmount') }}
            </button>
            <button
              v-for="bill in [5, 10, 20]"
              :key="bill"
              type="button"
              class="btn btn-xs rounded-lg btn-ghost bg-base-200/80"
              @click="setQuickUsd(bill)"
            >
              ${{ bill }}
            </button>
            <button
              v-for="riel in [20000, 50000]"
              :key="riel"
              type="button"
              class="btn btn-xs rounded-lg btn-ghost bg-base-200/80"
              @click="setQuickKhr(riel)"
            >
              {{ riel.toLocaleString('en-US') }} ៛
            </button>
          </div>

          <!-- Change Due / Remaining Summary -->
          <div
            class="rounded-2xl p-3.5 border flex items-center justify-between"
            :class="
              balanceDiffCents >= 0
                ? 'bg-success/10 border-success/30 text-success'
                : 'bg-warning/10 border-warning/30 text-warning'
            "
          >
            <span class="text-xs font-bold">
              {{
                balanceDiffCents >= 0
                  ? t('pos.changeDue')
                  : t('pos.remainingDue')
              }}
            </span>
            <div class="text-right">
              <p class="text-base font-extrabold leading-tight">
                {{ formatCentsUsd(Math.abs(balanceDiffCents)) }}
              </p>
              <p class="text-[11px] opacity-80">
                {{
                  formatCentsKhr(Math.abs(balanceDiffCents), exchangeRateKhr)
                }}
              </p>
            </div>
          </div>
        </div>

        <!-- KHQR Preview -->
        <div
          v-else-if="activeMethod === 'KHQR'"
          class="rounded-2xl border border-base-300/80 bg-base-200/40 p-5 flex flex-col items-center text-center gap-2.5"
        >
          <div
            class="h-36 w-36 rounded-2xl bg-base-100 border-2 border-dashed border-primary/40 flex flex-col items-center justify-center text-primary/70 gap-1"
          >
            <i class="fa-solid fa-qrcode text-5xl" />
            <span class="text-[10px] font-bold tracking-widest uppercase">
              KHQR
            </span>
          </div>
          <p class="text-xs font-semibold text-base-content/75">
            {{ t('pos.khqrScanPrompt') }}
          </p>
        </div>

        <!-- CARD Preview -->
        <div
          v-else
          class="rounded-2xl border border-base-300/80 bg-base-200/40 p-5 flex flex-col items-center text-center gap-2"
        >
          <div
            class="h-14 w-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center"
          >
            <i class="fa-solid fa-credit-card text-2xl" />
          </div>
          <p class="text-xs font-semibold text-base-content/75 max-w-xs">
            {{ t('pos.cardTerminalPrompt') }}
          </p>
        </div>
      </div>

      <!-- STEP 2: Thermal Receipt Preview -->
      <div
        v-else
        class="flex-1 overflow-y-auto scrollbar-thin p-5 bg-base-200/40"
      >
        <div id="pos-print-area">
          <div
            id="pos-print-receipt"
            class="pos-print-slip pos-print-cut bg-base-100 rounded-2xl border border-base-300/80 p-5 shadow-xs font-mono text-xs text-base-content space-y-3"
          >
          <div class="text-center border-b border-dashed border-base-300 pb-3">
            <p class="text-sm font-extrabold">{{ previewReceipt.branchName }}</p>
            <p class="text-[11px] opacity-65 mt-0.5">
              {{ t('pos.orderNumber') }} {{ previewReceipt.orderNumber }} ·
              {{
                previewReceipt.orderType === 'DINE_IN'
                  ? t('pos.dineIn')
                  : t('pos.takeaway')
              }}
            </p>
            <p class="text-[10px] opacity-55 mt-0.5">
              {{ previewReceipt.createdAt }}
            </p>
            <p v-if="previewReceipt.customerName" class="text-[11px] font-bold mt-1">
              {{ previewReceipt.customerName }}
            </p>
          </div>

          <!-- Items -->
          <div class="space-y-2 border-b border-dashed border-base-300 pb-3">
            <div
              v-for="item in previewReceipt.items"
              :key="item.key"
              class="space-y-0.5"
            >
              <div class="flex justify-between gap-2 font-semibold">
                <span>
                  {{ item.quantity }}x {{ getLabel(item.product) }}
                  <span v-if="item.variant">
                    ({{ getLabel(item.variant) }})
                  </span>
                </span>
                <span>{{ formatCentsUsd(computeLineTotalCents(item)) }}</span>
              </div>
              <p
                v-if="item.modifiers.length > 0"
                class="text-[10px] opacity-65 pl-3"
              >
                +
                {{
                  item.modifiers
                    .map((m) =>
                      getLabel({
                        nameEn: m.optionNameEn,
                        nameKm: m.optionNameKm,
                      }),
                    )
                    .join(', ')
                }}
              </p>
              <p v-if="item.note" class="text-[10px] opacity-65 pl-3 italic">
                "{{ item.note }}"
              </p>
            </div>
          </div>

          <!-- Totals -->
          <div class="space-y-1">
            <div
              class="flex justify-between text-sm font-extrabold pt-1.5 border-t border-dashed border-base-300"
            >
              <span>{{ t('pos.total') }}</span>
              <div class="text-right">
                <p>{{ formatCentsUsd(previewReceipt.totalCents) }}</p>
                <p class="text-[11px] font-semibold opacity-70">
                  {{
                    formatCentsKhr(
                      previewReceipt.totalCents,
                      previewReceipt.exchangeRateKhr,
                    )
                  }}
                </p>
              </div>
            </div>
            <div
              v-if="previewReceipt.paymentMethod === 'CASH'"
              class="flex justify-between opacity-75 pt-1"
            >
              <span>{{ t('pos.changeDue') }}</span>
              <span>{{ formatCentsUsd(previewReceipt.changeCents) }}</span>
            </div>
          </div>

          <p
            class="text-center text-[11px] opacity-65 pt-2 border-t border-dashed border-base-300"
          >
            {{ t('pos.thankYouReceipt') }}
          </p>
        </div>

          <!-- Slip 2: Barista Ticket (print-only, after thermal cut) -->
          <div
            id="pos-print-barista"
            class="hidden print:block pos-print-slip font-mono text-xs space-y-2"
          >
            <div class="text-center border-b border-dashed border-base-300 pb-2">
              <p class="text-xs font-extrabold uppercase tracking-wider">
                {{ t('pos.baristaTicket') }}
              </p>
              <p class="text-sm font-extrabold mt-0.5">
                {{ previewReceipt.orderNumber }} ·
                {{
                  previewReceipt.orderType === 'DINE_IN'
                    ? t('pos.dineIn')
                    : t('pos.takeaway')
                }}
              </p>
              <p v-if="previewReceipt.customerName" class="text-[11px] font-bold">
                {{ previewReceipt.customerName }}
              </p>
              <p class="text-[10px] opacity-75">
                {{ previewReceipt.createdAt }}
              </p>
            </div>

            <div class="space-y-2 pt-1">
              <div
                v-for="item in previewReceipt.items"
                :key="`barista-${item.key}`"
                class="border-b border-dotted border-base-300 pb-1.5"
              >
                <p class="text-xs font-extrabold">
                  {{ item.quantity }}x {{ getLabel(item.product) }}
                  <span v-if="item.variant">
                    ({{ getLabel(item.variant) }})
                  </span>
                </p>
                <p v-if="item.modifiers.length > 0" class="text-[11px] pl-2">
                  +
                  {{
                    item.modifiers
                      .map((m) =>
                        getLabel({
                          nameEn: m.optionNameEn,
                          nameKm: m.optionNameKm,
                        }),
                      )
                      .join(', ')
                  }}
                </p>
                <p v-if="item.note" class="text-[11px] font-bold italic pl-2">
                  * {{ item.note }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Footer Actions -->
      <div
        class="print:hidden p-4 border-t border-base-300/80 bg-base-100 flex items-center gap-2.5 shrink-0"
      >
        <template v-if="!previewReceipt">
          <UiButton
            variant="ghost"
            size="md"
            class="rounded-xl"
            @click="emit('close')"
          >
            {{ t('common.cancel') }}
          </UiButton>
          <UiButton
            variant="primary"
            size="md"
            class="flex-1 rounded-xl font-bold h-11"
            :loading="submitting"
            :disabled="!canComplete || submitting"
            icon="fa-solid fa-check text-sm"
            @click="handleCompleteOrder"
          >
            {{ t('pos.completePayment') }}
          </UiButton>
        </template>

        <template v-else>
          <UiButton
            variant="ghost"
            outline
            size="md"
            class="rounded-xl"
            icon="fa-solid fa-print text-xs"
            @click="handlePrint"
          >
            {{ t('pos.printReceipt') }}
          </UiButton>
          <UiButton
            variant="primary"
            size="md"
            class="flex-1 rounded-xl font-bold h-11"
            icon="fa-solid fa-plus text-xs"
            @click="handleNewOrder"
          >
            {{ t('pos.newOrder') }}
          </UiButton>
        </template>
      </div>
    </div>

    <form method="dialog" class="modal-backdrop">
      <button
        type="button"
        @click="previewReceipt ? handleNewOrder() : emit('close')"
      >
        {{ t('common.close') }}
      </button>
    </form>
  </dialog>
</template>
