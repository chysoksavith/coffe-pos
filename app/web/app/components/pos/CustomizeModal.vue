<script setup lang="ts">
import {
  formatCentsKhr,
  formatCentsUsd,
  formatDeltaCents,
  resolveUploadUrl,
  type BranchMenuItem,
  type ModifierGroupItem,
  type ModifierOptionItem,
  type ProductVariantItem,
} from '~/types/menu';
import {
  computeUnitPriceCents,
  getDefaultVariant,
  getModifierOptionKey,
  type PosCartItem,
  type PosSelectedModifier,
} from '~/types/pos';

const props = defineProps<{
  open: boolean;
  product: BranchMenuItem | null;
  editingItem?: PosCartItem | null;
  exchangeRateKhr: number;
}>();

const emit = defineEmits<{
  close: [];
  confirm: [
    payload: {
      product: BranchMenuItem;
      variant: ProductVariantItem | null;
      modifiers: PosSelectedModifier[];
      quantity: number;
      note: string;
      editingKey?: string;
    },
  ];
}>();

const config = useRuntimeConfig();
const toast = useToast();
const { t, locale } = useI18n();

const selectedVariantKey = ref<string | null>(null);
const selectedOptionsByGroup = ref<Record<string, string[]>>({});
const quantity = ref(1);
const note = ref('');

const activeModifierGroups = computed<ModifierGroupItem[]>(() =>
  (props.product?.modifierGroups ?? [])
    .map((link) => link.group)
    .filter((group) => group.isActive && group.options.length > 0),
);

const imageSrc = computed(() =>
  resolveUploadUrl(props.product?.imageUrl, config.public.apiBase),
);

const productTitle = computed(() => {
  if (!props.product) return '';
  return locale.value === 'km' && props.product.nameKm
    ? props.product.nameKm
    : props.product.nameEn;
});

const productSubtitle = computed(() => {
  if (!props.product?.nameKm) return null;
  return locale.value === 'km' ? props.product.nameEn : props.product.nameKm;
});

const selectedVariant = computed<ProductVariantItem | null>(() => {
  if (!props.product || props.product.variants.length === 0) return null;
  return (
    props.product.variants.find(
      (v) => (v.id ?? v.nameEn) === selectedVariantKey.value,
    ) ?? getDefaultVariant(props.product)
  );
});

const selectedModifiers = computed<PosSelectedModifier[]>(() => {
  const result: PosSelectedModifier[] = [];
  for (const group of activeModifierGroups.value) {
    const pickedIds = selectedOptionsByGroup.value[group.id] ?? [];
    for (const option of group.options) {
      const optKey = getModifierOptionKey(option);
      if (pickedIds.includes(optKey)) {
        result.push({
          groupId: group.id,
          groupNameEn: group.nameEn,
          groupNameKm: group.nameKm,
          optionId: optKey,
          optionNameEn: option.nameEn,
          optionNameKm: option.nameKm,
          priceDeltaCents: option.priceDeltaCents,
        });
      }
    }
  }
  return result;
});

const unitPriceCents = computed(() => {
  if (!props.product) return 0;
  return computeUnitPriceCents(
    props.product,
    selectedVariant.value,
    selectedModifiers.value,
  );
});

const totalPriceCents = computed(() => unitPriceCents.value * quantity.value);

/** Initializes variant, modifiers, quantity, and note whenever the modal opens. */
function initializeForm() {
  if (!props.product) return;

  if (props.editingItem) {
    selectedVariantKey.value =
      props.editingItem.variant?.id ?? props.editingItem.variant?.nameEn ?? null;
    const grouped: Record<string, string[]> = {};
    for (const group of activeModifierGroups.value) {
      grouped[group.id] = props.editingItem.modifiers
        .filter((m) => m.groupId === group.id)
        .map((m) => m.optionId);
    }
    selectedOptionsByGroup.value = grouped;
    quantity.value = props.editingItem.quantity;
    note.value = props.editingItem.note;
    return;
  }

  const defVariant = getDefaultVariant(props.product);
  selectedVariantKey.value = defVariant
    ? (defVariant.id ?? defVariant.nameEn)
    : null;

  const grouped: Record<string, string[]> = {};
  for (const group of activeModifierGroups.value) {
    if (group.isRequired && group.minSelect > 0 && group.options.length > 0) {
      grouped[group.id] = group.options
        .slice(0, Math.min(group.minSelect, group.options.length))
        .map((opt) => getModifierOptionKey(opt));
    } else {
      grouped[group.id] = [];
    }
  }
  selectedOptionsByGroup.value = grouped;
  quantity.value = 1;
  note.value = '';
}

watch(
  () => [props.open, props.product?.id, props.editingItem?.key],
  ([isOpen]) => {
    if (isOpen) {
      initializeForm();
    }
  },
  { immediate: true },
);

/** Returns the localized label for a variant, group, or modifier option. */
function getLabel(item: { nameEn: string; nameKm: string | null }): string {
  return locale.value === 'km' && item.nameKm ? item.nameKm : item.nameEn;
}

/** Returns a short selection rule hint for a modifier group. */
function getSelectionHint(group: ModifierGroupItem): string {
  const min = group.isRequired ? Math.max(1, group.minSelect) : group.minSelect;
  const max = group.maxSelect;
  if (max > 0 && min === max) {
    return t('pos.selectExact', { count: max });
  }
  if (min > 0 && max > min) {
    return t('pos.selectRange', { min, max });
  }
  if (max > 0) {
    return t('pos.selectUpTo', { max });
  }
  return '';
}

/** Checks whether a modifier option is currently selected. */
function isOptionSelected(groupId: string, option: ModifierOptionItem): boolean {
  const optKey = getModifierOptionKey(option);
  return (selectedOptionsByGroup.value[groupId] ?? []).includes(optKey);
}

/** Returns true if a required modifier group currently meets its minimum selection rule. */
function isGroupSatisfied(group: ModifierGroupItem): boolean {
  const min = group.isRequired ? Math.max(1, group.minSelect) : group.minSelect;
  return (selectedOptionsByGroup.value[group.id] ?? []).length >= min;
}

/** Toggles a modifier option while enforcing single-select and maxSelect limits. */
function toggleOption(group: ModifierGroupItem, option: ModifierOptionItem) {
  const optKey = getModifierOptionKey(option);
  const current = [...(selectedOptionsByGroup.value[group.id] ?? [])];
  const exists = current.includes(optKey);

  if (group.maxSelect === 1) {
    if (exists && !group.isRequired && group.minSelect === 0) {
      selectedOptionsByGroup.value[group.id] = [];
    } else {
      selectedOptionsByGroup.value[group.id] = [optKey];
    }
    return;
  }

  if (exists) {
    selectedOptionsByGroup.value[group.id] = current.filter((id) => id !== optKey);
    return;
  }

  if (group.maxSelect > 0 && current.length >= group.maxSelect) {
    return;
  }
  selectedOptionsByGroup.value[group.id] = [...current, optKey];
}

/** Validates required modifier groups and emits the customized cart item payload. */
function handleConfirm() {
  if (!props.product) return;

  for (const group of activeModifierGroups.value) {
    const requiredMin = group.isRequired
      ? Math.max(1, group.minSelect)
      : group.minSelect;
    const count = (selectedOptionsByGroup.value[group.id] ?? []).length;
    if (count < requiredMin) {
      toast.warning(
        t('pos.completeRequiredModifiers', { group: getLabel(group) }),
      );
      return;
    }
  }

  emit('confirm', {
    product: props.product,
    variant: selectedVariant.value,
    modifiers: selectedModifiers.value,
    quantity: quantity.value,
    note: note.value.trim(),
    editingKey: props.editingItem?.key,
  });
}
</script>

<template>
  <dialog
    class="modal modal-bottom sm:modal-middle"
    :class="{ 'modal-open': open }"
  >
    <div
      v-if="product"
      class="modal-box max-w-xl w-full p-0 rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[90vh] bg-base-100 border border-base-300/80 shadow-2xl"
    >
      <!-- Scrollable Drink Summary + Options -->
      <div class="flex-1 overflow-y-auto scrollbar-thin p-4 sm:p-5 space-y-4">
        <!-- Compact Drink Row (Image + Title + Live Price + Close) -->
        <div class="flex items-center gap-3.5">
          <div
            class="h-16 w-16 rounded-2xl bg-base-200 border border-base-300/70 overflow-hidden flex items-center justify-center shrink-0"
          >
            <img
              v-if="imageSrc"
              :src="imageSrc"
              :alt="productTitle"
              class="h-full w-full object-cover"
            />
            <i
              v-else
              :class="product.category.icon || 'fa-solid fa-mug-hot'"
              class="text-2xl text-primary/45"
            />
          </div>

          <div class="min-w-0 flex-1">
            <h3 class="text-base font-extrabold text-base-content leading-snug truncate">
              {{ productTitle }}
            </h3>
            <p
              v-if="productSubtitle"
              class="text-xs text-base-content/55 truncate"
            >
              {{ productSubtitle }}
            </p>
            <div class="flex items-baseline gap-2 mt-1">
              <span class="text-base font-extrabold text-primary leading-none">
                {{ formatCentsUsd(unitPriceCents) }}
              </span>
              <span class="text-xs font-medium text-base-content/55 leading-none">
                {{ formatCentsKhr(unitPriceCents, exchangeRateKhr) }}
              </span>
            </div>
          </div>

          <button
            type="button"
            class="btn btn-ghost btn-sm btn-circle text-base-content/60 self-start shrink-0"
            :aria-label="t('common.close')"
            @click="emit('close')"
          >
            <i class="fa-solid fa-xmark text-sm" />
          </button>
        </div>

        <!-- Customization Sections -->
        <div class="space-y-4 pt-3 border-t border-base-200/90">
          <!-- Variants (Size / Temperature) -->
          <section v-if="product.variants.length > 0" class="space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <h4 class="text-sm font-bold text-base-content">
                  {{ t('pos.selectSize') }}
                </h4>
              </div>
              <UiBadge variant="success" size="xs">
                <i class="fa-solid fa-check text-[9px]" />
                {{ t('pos.requiredBadge') }}
              </UiBadge>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <button
                v-for="variant in product.variants"
                :key="variant.id ?? variant.nameEn"
                type="button"
                class="relative flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border text-left transition-all cursor-pointer"
                :class="
                  (variant.id ?? variant.nameEn) === selectedVariantKey
                    ? 'bg-primary/10 border-primary text-primary ring-1 ring-primary/25 shadow-xs'
                    : 'bg-base-100 border-base-300/80 text-base-content hover:border-primary/40 hover:bg-base-200/40'
                "
                @click="selectedVariantKey = variant.id ?? variant.nameEn"
              >
                <div class="flex items-center gap-2 min-w-0">
                  <span
                    class="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors"
                    :class="
                      (variant.id ?? variant.nameEn) === selectedVariantKey
                        ? 'border-primary bg-primary text-primary-content'
                        : 'border-base-content/30'
                    "
                  >
                    <i
                      v-if="
                        (variant.id ?? variant.nameEn) === selectedVariantKey
                      "
                      class="fa-solid fa-check text-[9px]"
                    />
                  </span>
                  <div class="min-w-0">
                    <p class="text-xs font-bold leading-snug truncate">
                      {{ getLabel(variant) }}
                    </p>
                    <p class="text-[11px] opacity-75">
                      {{
                        variant.priceDeltaCents === 0
                          ? formatCentsUsd(product.effectivePriceCents)
                          : formatDeltaCents(variant.priceDeltaCents)
                      }}
                    </p>
                  </div>
                </div>
              </button>
            </div>
          </section>

          <!-- Modifier Groups -->
          <section
            v-for="group in activeModifierGroups"
            :key="group.id"
            class="space-y-2.5 pt-4 border-t border-base-200/90"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-baseline gap-2 min-w-0 flex-wrap">
                <h4 class="text-sm font-bold text-base-content">
                  {{ getLabel(group) }}
                </h4>
                <span
                  v-if="getSelectionHint(group)"
                  class="text-[11px] text-base-content/50"
                >
                  {{ getSelectionHint(group) }}
                </span>
              </div>

              <UiBadge
                :variant="
                  group.isRequired
                    ? isGroupSatisfied(group)
                      ? 'success'
                      : 'warning'
                    : 'neutral'
                "
                size="xs"
                class="shrink-0"
              >
                <i
                  v-if="group.isRequired && isGroupSatisfied(group)"
                  class="fa-solid fa-check text-[9px]"
                />
                {{
                  group.isRequired
                    ? t('pos.requiredBadge')
                    : t('pos.optionalBadge')
                }}
              </UiBadge>
            </div>

            <!-- Single-select pills (e.g. Sugar / Ice) vs Multi-select cards (e.g. Toppings) -->
            <div
              class="grid gap-2"
              :class="
                group.maxSelect === 1
                  ? 'grid-cols-2 sm:grid-cols-4'
                  : 'grid-cols-1 sm:grid-cols-2'
              "
            >
              <button
                v-for="option in group.options"
                :key="getModifierOptionKey(option)"
                type="button"
                class="flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border text-left transition-all cursor-pointer"
                :class="
                  isOptionSelected(group.id, option)
                    ? 'bg-primary/10 border-primary text-primary ring-1 ring-primary/25 shadow-xs'
                    : 'bg-base-100 border-base-300/80 text-base-content hover:border-primary/40 hover:bg-base-200/40'
                "
                @click="toggleOption(group, option)"
              >
                <div class="flex items-center gap-2 min-w-0">
                  <!-- Radio dot for single-select, checkbox for multi-select -->
                  <span
                    class="flex h-4 w-4 shrink-0 items-center justify-center border transition-colors"
                    :class="[
                      group.maxSelect === 1 ? 'rounded-full' : 'rounded-md',
                      isOptionSelected(group.id, option)
                        ? 'border-primary bg-primary text-primary-content'
                        : 'border-base-content/30',
                    ]"
                  >
                    <i
                      v-if="isOptionSelected(group.id, option)"
                      class="fa-solid fa-check text-[9px]"
                    />
                  </span>
                  <span class="text-xs font-semibold leading-snug">
                    {{ getLabel(option) }}
                  </span>
                </div>

                <span
                  v-if="option.priceDeltaCents !== 0"
                  class="text-[11px] font-bold shrink-0 px-1.5 py-0.5 rounded-md"
                  :class="
                    isOptionSelected(group.id, option)
                      ? 'bg-primary/15 text-primary'
                      : 'bg-base-200/80 text-base-content/70'
                  "
                >
                  {{ formatDeltaCents(option.priceDeltaCents) }}
                </span>
              </button>
            </div>
          </section>

          <!-- Barista Note -->
          <section class="space-y-2 pt-4 border-t border-base-200/90">
            <label class="text-sm font-bold text-base-content flex items-center gap-1.5">
              <i class="fa-regular fa-note-sticky text-xs text-primary/70" />
              <span>{{ t('pos.itemNote') }}</span>
            </label>
            <FormInput
              v-model="note"
              size="sm"
              input-class="rounded-2xl"
              :placeholder="t('pos.itemNotePlaceholder')"
            />
          </section>
        </div>
      </div>

      <!-- Sticky Footer: Quantity Stepper + Add/Update CTA -->
      <div
        class="px-5 py-3.5 border-t border-base-300/80 bg-base-100 flex items-center justify-between gap-3 shrink-0"
      >
        <div
          class="inline-flex items-center gap-1 p-1 rounded-2xl bg-base-200/70 border border-base-300/70"
        >
          <button
            type="button"
            class="btn btn-ghost btn-sm btn-square rounded-xl h-9 w-9 min-h-0"
            :disabled="quantity <= 1"
            @click="quantity = Math.max(1, quantity - 1)"
          >
            <i class="fa-solid fa-minus text-xs" />
          </button>
          <span class="w-8 text-center text-sm font-extrabold text-base-content">
            {{ quantity }}
          </span>
          <button
            type="button"
            class="btn btn-ghost btn-sm btn-square rounded-xl h-9 w-9 min-h-0"
            @click="quantity += 1"
          >
            <i class="fa-solid fa-plus text-xs" />
          </button>
        </div>

        <UiButton
          variant="primary"
          size="md"
          class="flex-1 rounded-2xl font-bold h-11 shadow-sm"
          @click="handleConfirm"
        >
          <span>
            {{ editingItem ? t('pos.updateItem') : t('pos.addToOrder') }}
          </span>
          <span class="opacity-80">·</span>
          <span>{{ formatCentsUsd(totalPriceCents) }}</span>
        </UiButton>
      </div>
    </div>

    <form method="dialog" class="modal-backdrop">
      <button type="button" @click="emit('close')">
        {{ t('common.close') }}
      </button>
    </form>
  </dialog>
</template>
