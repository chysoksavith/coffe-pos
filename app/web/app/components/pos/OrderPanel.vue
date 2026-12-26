<script setup lang="ts">
import type { CustomerItem } from '~/types/customer';
import {
  formatCentsKhr,
  formatCentsUsd,
  resolveUploadUrl,
} from '~/types/menu';
import {
  computeLineTotalCents,
  computeTaxCents,
  type PosCartItem,
  type PosOrderType,
  type PosPaymentMethod,
} from '~/types/pos';

const props = withDefaults(
  defineProps<{
    items: PosCartItem[];
    orderType: PosOrderType;
    paymentMethod: PosPaymentMethod;
    selectedCustomer?: CustomerItem | null;
    branchName?: string | null;
    exchangeRateKhr?: number;
    taxRateBps?: number;
    showCloseButton?: boolean;
  }>(),
  {
    selectedCustomer: null,
    branchName: null,
    exchangeRateKhr: 4100,
    taxRateBps: 0,
    showCloseButton: false,
  },
);

const emit = defineEmits<{
  'update:orderType': [value: PosOrderType];
  'update:paymentMethod': [value: PosPaymentMethod];
  'select-customer': [];
  increment: [key: string];
  decrement: [key: string];
  remove: [key: string];
  edit: [item: PosCartItem];
  clear: [];
  checkout: [];
  close: [];
}>();

const config = useRuntimeConfig();
const { t, locale } = useI18n();

const confirmClearOpen = ref(false);

/** Resolves the product thumbnail URL for a cart item. */
function getItemImage(imageUrl: string | null): string | null {
  return resolveUploadUrl(imageUrl, config.public.apiBase);
}

const totalQuantity = computed(() =>
  props.items.reduce((sum, item) => sum + item.quantity, 0),
);

const subtotalCents = computed(() =>
  props.items.reduce((sum, item) => sum + computeLineTotalCents(item), 0),
);

const taxCents = computed(() =>
  computeTaxCents(subtotalCents.value, props.taxRateBps),
);

const totalCents = computed(() => subtotalCents.value + taxCents.value);

const taxPercent = computed(() =>
  Number((props.taxRateBps / 100).toFixed(2)),
);

const paymentMethods = computed(() => [
  {
    id: 'CASH' as const,
    label: t('pos.payCash'),
    icon: 'fa-solid fa-money-bill-wave',
  },
  { id: 'KHQR' as const, label: t('pos.payKhqr'), icon: 'fa-solid fa-qrcode' },
  {
    id: 'CARD' as const,
    label: t('pos.payCard'),
    icon: 'fa-solid fa-credit-card',
  },
]);

/** Returns the localized display label for a product, variant, or modifier. */
function getLabel(entry: { nameEn: string; nameKm: string | null }): string {
  return locale.value === 'km' && entry.nameKm ? entry.nameKm : entry.nameEn;
}

/** Confirms clearing all items from the active order ticket. */
function handleConfirmClear() {
  confirmClearOpen.value = false;
  emit('clear');
}
</script>

<template>
  <aside
    class="w-full h-full lg:w-[22.5rem] xl:w-[25rem] shrink-0 bg-base-100 lg:border-l border-base-300 flex flex-col min-h-0"
  >
    <!-- Order Panel Header -->
    <div class="px-4 py-3.5 border-b border-base-300/80 shrink-0 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <span
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
          >
            <i class="fa-solid fa-receipt text-sm" />
          </span>
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <h2 class="text-sm font-bold text-base-content truncate">
                {{ t('pos.currentOrder') }}
              </h2>
              <UiBadge
                v-if="totalQuantity > 0"
                variant="primary"
                size="xs"
                :soft="false"
              >
                {{ totalQuantity }}
              </UiBadge>
            </div>
            <p
              v-if="branchName"
              class="text-[11px] text-base-content/55 truncate"
            >
              {{ branchName }}
            </p>
          </div>
        </div>

        <div class="flex items-center gap-1 shrink-0">
          <UiButton
            variant="ghost"
            size="xs"
            :disabled="items.length === 0"
            class="text-error/80 hover:text-error"
            icon="fa-solid fa-trash-can text-[11px]"
            @click="confirmClearOpen = true"
          >
            {{ t('pos.clearOrder') }}
          </UiButton>
          <button
            v-if="showCloseButton"
            type="button"
            class="btn btn-ghost btn-xs btn-circle text-base-content/60 lg:hidden"
            :aria-label="t('common.close')"
            @click="emit('close')"
          >
            <i class="fa-solid fa-xmark text-sm" />
          </button>
        </div>
      </div>

      <!-- Dine-In / Takeaway Segmented Control -->
      <div class="grid grid-cols-2 gap-1 p-1 rounded-xl bg-base-200/80">
        <button
          type="button"
          class="flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer"
          :class="
            orderType === 'DINE_IN'
              ? 'bg-base-100 text-primary shadow-xs'
              : 'text-base-content/65 hover:text-base-content'
          "
          @click="emit('update:orderType', 'DINE_IN')"
        >
          <i class="fa-solid fa-mug-saucer text-[11px]" />
          <span>{{ t('pos.dineIn') }}</span>
        </button>
        <button
          type="button"
          class="flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer"
          :class="
            orderType === 'TAKEAWAY'
              ? 'bg-base-100 text-primary shadow-xs'
              : 'text-base-content/65 hover:text-base-content'
          "
          @click="emit('update:orderType', 'TAKEAWAY')"
        >
          <i class="fa-solid fa-bag-shopping text-[11px]" />
          <span>{{ t('pos.takeaway') }}</span>
        </button>
      </div>

      <!-- Customer Selector Trigger -->
      <button
        type="button"
        class="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-base-200/60 hover:bg-base-200 border border-base-300/70 hover:border-primary/40 text-left transition-all cursor-pointer"
        @click="emit('select-customer')"
      >
        <div class="flex items-center gap-2 min-w-0">
          <i
            :class="
              selectedCustomer?.isWalkIn !== false
                ? 'fa-solid fa-person-walking text-primary'
                : 'fa-regular fa-user text-primary'
            "
            class="text-xs shrink-0"
          />
          <span class="text-xs font-semibold text-base-content truncate">
            {{ selectedCustomer?.name ?? t('pos.walkInDefault') }}
          </span>
          <UiBadge
            v-if="selectedCustomer?.isWalkIn"
            variant="primary"
            size="xs"
          >
            {{ t('customers.walkInBadge') }}
          </UiBadge>
        </div>
        <div class="flex items-center gap-1.5 shrink-0 text-[11px] text-base-content/55">
          <span v-if="selectedCustomer && !selectedCustomer.isWalkIn && selectedCustomer.phone">
            {{ selectedCustomer.phone }}
          </span>
          <i class="fa-solid fa-chevron-right text-[10px]" />
        </div>
      </button>
    </div>

    <!-- Cart Line Items -->
    <div
      v-if="items.length === 0"
      class="flex-1 min-h-[10rem] overflow-y-auto scrollbar-thin px-5 py-8 flex flex-col items-center justify-center text-center"
    >
      <div
        class="flex h-14 w-14 items-center justify-center rounded-2xl bg-base-200/80 text-base-content/35 mb-3"
      >
        <i class="fa-solid fa-mug-hot text-2xl" />
      </div>
      <p class="text-sm font-semibold text-base-content/80">
        {{ t('pos.emptyCartTitle') }}
      </p>
      <p class="text-xs text-base-content/55 mt-1 max-w-[16rem]">
        {{ t('pos.emptyCartDesc') }}
      </p>
    </div>

    <div
      v-else
      class="flex-1 min-h-[10rem] overflow-y-auto scrollbar-thin p-3 space-y-2"
    >
      <div
        v-for="item in items"
        :key="item.key"
        class="p-2.5 rounded-2xl bg-base-200/45 border border-base-300/60 hover:border-primary/35 transition-colors"
      >
        <div class="flex items-start gap-2.5">
          <!-- Drink Thumbnail -->
          <button
            type="button"
            class="h-12 w-12 rounded-xl bg-base-100 border border-base-300/70 overflow-hidden flex items-center justify-center shrink-0 cursor-pointer"
            @click="emit('edit', item)"
          >
            <img
              v-if="getItemImage(item.product.imageUrl)"
              :src="getItemImage(item.product.imageUrl)!"
              :alt="getLabel(item.product)"
              loading="lazy"
              class="h-full w-full object-cover"
            />
            <i
              v-else
              :class="item.product.category.icon || 'fa-solid fa-mug-hot'"
              class="text-base text-primary/45"
            />
          </button>

          <!-- Item Info & Controls -->
          <div class="flex-1 min-w-0">
            <div class="flex items-start justify-between gap-2">
              <button
                type="button"
                class="flex-1 min-w-0 text-left cursor-pointer group"
                @click="emit('edit', item)"
              >
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span
                    class="text-xs font-bold text-base-content group-hover:text-primary transition-colors leading-snug"
                  >
                    {{ getLabel(item.product) }}
                  </span>
                  <span
                    v-if="item.variant"
                    class="px-1.5 py-0.5 rounded-md bg-primary/10 text-primary text-[10px] font-semibold leading-none"
                  >
                    {{ getLabel(item.variant) }}
                  </span>
                </div>

                <!-- Selected Modifiers -->
                <p
                  v-if="item.modifiers.length > 0"
                  class="text-[11px] text-base-content/60 mt-0.5 leading-snug line-clamp-2"
                >
                  {{
                    item.modifiers
                      .map((m) =>
                        getLabel({
                          nameEn: m.optionNameEn,
                          nameKm: m.optionNameKm,
                        }),
                      )
                      .join(' · ')
                  }}
                </p>

                <!-- Barista Note -->
                <p
                  v-if="item.note"
                  class="text-[11px] text-warning-content/80 bg-warning/15 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md mt-1 max-w-full"
                >
                  <i class="fa-regular fa-note-sticky text-[10px] shrink-0" />
                  <span class="truncate">{{ item.note }}</span>
                </p>
              </button>

              <!-- Line Price -->
              <div class="text-right shrink-0">
                <p class="text-xs font-extrabold text-primary">
                  {{ formatCentsUsd(computeLineTotalCents(item)) }}
                </p>
              </div>
            </div>

            <!-- Quantity Stepper & Actions -->
            <div class="flex items-center justify-between gap-2 mt-2">
              <div
                class="inline-flex items-center gap-1 rounded-lg bg-base-100 border border-base-300/70 p-0.5"
              >
                <button
                  type="button"
                  class="btn btn-ghost btn-xs btn-square h-6 w-6 min-h-0 rounded-md"
                  @click="emit('decrement', item.key)"
                >
                  <i
                    :class="
                      item.quantity === 1
                        ? 'fa-solid fa-trash-can text-[10px] text-error'
                        : 'fa-solid fa-minus text-[10px]'
                    "
                  />
                </button>
                <span
                  class="w-6 text-center text-xs font-bold text-base-content"
                >
                  {{ item.quantity }}
                </span>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs btn-square h-6 w-6 min-h-0 rounded-md"
                  @click="emit('increment', item.key)"
                >
                  <i class="fa-solid fa-plus text-[10px]" />
                </button>
              </div>

              <div class="flex items-center gap-1">
                <button
                  type="button"
                  class="btn btn-ghost btn-xs h-6 min-h-0 px-1.5 text-[11px] text-base-content/60 hover:text-primary"
                  @click="emit('edit', item)"
                >
                  <i class="fa-solid fa-sliders text-[10px]" />
                  <span>{{ t('common.edit') }}</span>
                </button>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs btn-square h-6 w-6 min-h-0 text-base-content/45 hover:text-error"
                  :aria-label="t('common.delete')"
                  @click="emit('remove', item.key)"
                >
                  <i class="fa-solid fa-xmark text-xs" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Totals & Payment Method -->
    <div
      class="p-4 border-t border-base-300/80 bg-base-200/40 shrink-0 space-y-3.5"
    >
      <div class="space-y-1.5 text-xs">
        <div class="flex items-center justify-between text-base-content/70">
          <span>{{ t('pos.subtotal') }}</span>
          <span class="font-medium">{{ formatCentsUsd(subtotalCents) }}</span>
        </div>
        <div class="flex items-center justify-between text-base-content/70">
          <span>{{ t('pos.tax', { rate: taxPercent }) }}</span>
          <span class="font-medium">{{ formatCentsUsd(taxCents) }}</span>
        </div>
        <div
          class="pt-2 mt-2 border-t border-base-300/80 flex items-baseline justify-between"
        >
          <span class="text-sm font-bold text-base-content">
            {{ t('pos.total') }}
          </span>
          <div class="text-right">
            <p class="text-lg font-extrabold text-primary leading-tight">
              {{ formatCentsUsd(totalCents) }}
            </p>
            <p class="text-[11px] text-base-content/60">
              {{ formatCentsKhr(totalCents, exchangeRateKhr) }}
            </p>
          </div>
        </div>
      </div>

      <!-- Payment Method Pills -->
      <div class="space-y-1.5">
        <p
          class="text-[11px] font-semibold uppercase tracking-wider text-base-content/55"
        >
          {{ t('pos.paymentMethod') }}
        </p>
        <div class="grid grid-cols-3 gap-1.5">
          <button
            v-for="method in paymentMethods"
            :key="method.id"
            type="button"
            class="flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer"
            :class="
              paymentMethod === method.id
                ? 'bg-primary/10 border-primary text-primary'
                : 'bg-base-100 border-base-300/80 text-base-content/70 hover:border-base-content/30'
            "
            @click="emit('update:paymentMethod', method.id)"
          >
            <i :class="method.icon" class="text-sm" />
            <span class="text-[11px]">{{ method.label }}</span>
          </button>
        </div>
      </div>

      <!-- Charge Button -->
      <UiButton
        variant="primary"
        size="md"
        block
        :disabled="items.length === 0"
        class="rounded-xl h-11 font-bold"
        icon="fa-solid fa-cash-register text-sm"
        @click="emit('checkout')"
      >
        {{ t('pos.chargeOrder', { amount: formatCentsUsd(totalCents) }) }}
      </UiButton>
    </div>

    <UiConfirmModal
      :open="confirmClearOpen"
      :title="t('pos.clearOrderTitle')"
      :message="t('pos.clearOrderConfirm', { count: totalQuantity })"
      :confirm-text="t('pos.clearOrder')"
      variant="error"
      @confirm="handleConfirmClear"
      @cancel="confirmClearOpen = false"
    />
  </aside>
</template>
