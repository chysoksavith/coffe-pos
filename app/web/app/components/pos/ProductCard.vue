<script setup lang="ts">
import {
  formatCentsKhr,
  formatCentsUsd,
  resolveUploadUrl,
  type BranchMenuItem,
} from '~/types/menu';

const props = withDefaults(
  defineProps<{
    item: BranchMenuItem;
    exchangeRateKhr: number;
    cartQty?: number;
  }>(),
  {
    cartQty: 0,
  },
);

const emit = defineEmits<{
  select: [item: BranchMenuItem];
}>();

const config = useRuntimeConfig();
const { t, locale } = useI18n();

const imageSrc = computed(() =>
  resolveUploadUrl(props.item.imageUrl, config.public.apiBase),
);

const isDisabled = computed(
  () => !props.item.isAvailable || props.item.outOfStock,
);

const primaryName = computed(() =>
  locale.value === 'km' && props.item.nameKm
    ? props.item.nameKm
    : props.item.nameEn,
);

const secondaryName = computed(() => {
  if (!props.item.nameKm) return null;
  return locale.value === 'km' ? props.item.nameEn : props.item.nameKm;
});

const usdPrice = computed(() =>
  formatCentsUsd(props.item.effectivePriceCents),
);

const khrPrice = computed(() =>
  formatCentsKhr(props.item.effectivePriceCents, props.exchangeRateKhr),
);
</script>

<template>
  <button
    type="button"
    :disabled="isDisabled"
    class="group relative flex flex-col rounded-2xl bg-base-100 border text-left overflow-hidden transition-all duration-150 select-none w-full"
    :class="
      isDisabled
        ? 'border-base-300/80 opacity-60 grayscale-[35%] cursor-not-allowed'
        : cartQty > 0
          ? 'border-primary/70 ring-1 ring-primary/25 shadow-xs hover:shadow-md active:scale-[0.985] cursor-pointer'
          : 'border-base-300/80 hover:border-primary/50 hover:shadow-md active:scale-[0.985] cursor-pointer'
    "
    @click="emit('select', item)"
  >
    <!-- Drink Photo / Fallback Thumbnail -->
    <div
      class="relative aspect-[4/3] w-full bg-base-200/80 overflow-hidden flex items-center justify-center"
    >
      <img
        v-if="imageSrc"
        :src="imageSrc"
        :alt="primaryName"
        loading="lazy"
        class="h-full w-full object-cover transition-transform duration-300"
        :class="{ 'group-hover:scale-105': !isDisabled }"
      />
      <div
        v-else
        class="flex flex-col items-center justify-center gap-1.5 text-primary/35"
      >
        <i
          :class="item.category.icon || 'fa-solid fa-mug-hot'"
          class="text-3xl"
        />
      </div>

      <!-- Top-Left Status / Cart Qty Badge -->
      <div class="absolute top-2 left-2 flex flex-wrap gap-1">
        <UiBadge v-if="item.outOfStock" variant="error" size="xs" :soft="false">
          {{ t('menu.outOfStock') }}
        </UiBadge>
        <UiBadge
          v-else-if="!item.isAvailable"
          variant="neutral"
          size="xs"
          :soft="false"
        >
          {{ t('pos.unavailable') }}
        </UiBadge>
        <span
          v-else-if="cartQty > 0"
          class="inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full bg-primary text-primary-content text-xs font-extrabold shadow-sm"
          :title="t('pos.inCartCount', { count: cartQty })"
        >
          {{ cartQty }}
        </span>
      </div>

      <!-- Top-Right Variant Pill -->
      <span
        v-if="item.variants.length > 0 && !isDisabled"
        class="absolute top-2 right-2 px-2 py-0.5 rounded-lg bg-base-100/90 backdrop-blur-xs text-[10px] font-semibold text-base-content/80 border border-base-300/60 shadow-xs"
      >
        {{ t('pos.sizesCount', { count: item.variants.length }) }}
      </span>
    </div>

    <!-- Card Details -->
    <div class="flex flex-1 flex-col justify-between p-3 gap-2">
      <div class="min-w-0">
        <h3
          class="text-sm font-bold text-base-content leading-snug line-clamp-2"
        >
          {{ primaryName }}
        </h3>
        <p
          v-if="secondaryName"
          class="text-[11px] text-base-content/55 truncate mt-0.5"
        >
          {{ secondaryName }}
        </p>
      </div>

      <!-- Modifier / SKU Hint + Dual-Currency Price -->
      <div class="pt-1 border-t border-base-200 flex items-end justify-between gap-2">
        <div class="min-w-0">
          <p class="text-base font-extrabold text-primary leading-tight">
            {{ usdPrice }}
          </p>
          <p class="text-[11px] text-base-content/55 leading-tight mt-0.5">
            {{ khrPrice }}
          </p>
        </div>

        <span
          v-if="item.modifierGroups.length > 0"
          class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-base-200/80 text-[10px] font-medium text-base-content/65 shrink-0"
          :title="t('pos.customizable')"
        >
          <i class="fa-solid fa-sliders text-[9px]" />
          <span class="hidden sm:inline">{{ t('pos.customizable') }}</span>
        </span>
      </div>
    </div>
  </button>
</template>
