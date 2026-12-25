<script setup lang="ts">
import {
  dollarsToCents,
  resolveUploadUrl,
  type CategoryItem,
  type ModifierGroupItem,
  type ProductItem,
} from '~/types/menu';

interface EditableVariant {
  id?: string;
  nameEn: string;
  nameKm: string;
  priceDeltaUsd: string;
  isDefault: boolean;
}

const props = defineProps<{
  initialProduct?: ProductItem | null;
  categories: CategoryItem[];
  modifierGroups: ModifierGroupItem[];
  submitting: boolean;
}>();

const emit = defineEmits<{
  submit: [
    payload: {
      sku: string;
      nameEn: string;
      nameKm: string | null;
      description: string | null;
      imageUrl: string | null;
      basePriceCents: number;
      categoryId: string;
      isActive: boolean;
      variants: {
        id?: string;
        nameEn: string;
        nameKm: string | null;
        priceDeltaCents: number;
        isDefault: boolean;
        sortOrder: number;
      }[];
      modifierGroupIds: string[];
    },
  ];
}>();

const toast = useToast();
const config = useRuntimeConfig();
const { t } = useI18n();

const form = reactive({
  sku: '',
  nameEn: '',
  nameKm: '',
  description: '',
  imageUrl: null as string | null,
  basePriceUsd: '2.50',
  categoryId: '',
  isActive: true,
});

const variants = ref<EditableVariant[]>([]);
const selectedModifierGroupIds = ref<string[]>([]);

const categoryOptions = computed(() =>
  props.categories.map((cat) => ({
    label: cat.nameKm ? `${cat.nameEn} — ${cat.nameKm}` : cat.nameEn,
    value: cat.id,
  })),
);

const resolvedPreviewUrl = computed(() =>
  resolveUploadUrl(form.imageUrl, String(config.public.apiBase)),
);

watch(
  () => props.initialProduct,
  (product) => {
    if (!product) return;
    form.sku = product.sku;
    form.nameEn = product.nameEn;
    form.nameKm = product.nameKm ?? '';
    form.description = product.description ?? '';
    form.imageUrl = product.imageUrl ?? null;
    form.basePriceUsd = (product.basePriceCents / 100).toFixed(2);
    form.categoryId = product.categoryId;
    form.isActive = product.isActive;
    variants.value = product.variants.map((v) => ({
      id: v.id,
      nameEn: v.nameEn,
      nameKm: v.nameKm ?? '',
      priceDeltaUsd: (v.priceDeltaCents / 100).toFixed(2),
      isDefault: v.isDefault,
    }));
    selectedModifierGroupIds.value = product.modifierGroups.map(
      (link) => link.groupId,
    );
  },
  { immediate: true },
);

/** Appends a single blank variant row. */
function addVariantRow() {
  variants.value.push({
    nameEn: '',
    nameKm: '',
    priceDeltaUsd: '0.00',
    isDefault: variants.value.length === 0,
  });
}

/** Populates standard coffee Hot/Iced S-M-L variants quickly. */
function addCoffeePresets() {
  const hasDefault = variants.value.some((v) => v.isDefault);
  variants.value.push(
    { nameEn: 'Hot S', nameKm: 'ក្ដៅ តូច', priceDeltaUsd: '0.00', isDefault: false },
    { nameEn: 'Iced M', nameKm: 'ត្រជាក់ កណ្ដាល', priceDeltaUsd: '0.25', isDefault: !hasDefault },
    { nameEn: 'Iced L', nameKm: 'ត្រជាក់ ធំ', priceDeltaUsd: '0.75', isDefault: false },
  );
}

/** Marks the variant at the given index as the single default variant. */
function setDefaultVariant(index: number) {
  variants.value.forEach((v, idx) => {
    v.isDefault = idx === index;
  });
}

/** Removes a variant row and keeps a valid default if variants remain. */
function removeVariantRow(index: number) {
  variants.value.splice(index, 1);
  if (variants.value.length > 0 && !variants.value.some((v) => v.isDefault)) {
    const first = variants.value[0];
    if (first) first.isDefault = true;
  }
}

/** Emits the validated product payload to the parent page. */
function handleSubmit() {
  if (!form.categoryId) {
    toast.error(t('menu.selectCategory'));
    return;
  }

  const normalizedVariants = variants.value
    .filter((v) => v.nameEn.trim().length > 0)
    .map((v, idx) => ({
      ...(v.id ? { id: v.id } : {}),
      nameEn: v.nameEn.trim(),
      nameKm: v.nameKm.trim() || null,
      priceDeltaCents: dollarsToCents(v.priceDeltaUsd),
      isDefault: v.isDefault,
      sortOrder: idx + 1,
    }));

  emit('submit', {
    sku: form.sku.trim().toUpperCase(),
    nameEn: form.nameEn.trim(),
    nameKm: form.nameKm.trim() || null,
    description: form.description.trim() || null,
    imageUrl: form.imageUrl?.trim() || null,
    basePriceCents: Math.max(0, dollarsToCents(form.basePriceUsd)),
    categoryId: form.categoryId,
    isActive: form.isActive,
    variants: normalizedVariants,
    modifierGroupIds: [...selectedModifierGroupIds.value],
  });
}
</script>

<template>
  <form class="flex flex-col gap-5 w-full" @submit.prevent="handleSubmit">
    <!-- Core Details + Photo -->
    <section
      class="rounded-2xl bg-base-100 border border-base-300/80 p-5 flex flex-col gap-4 shadow-xs w-full"
    >
      <h2 class="text-sm font-bold text-base-content">
        {{ t('menu.productDetails') }}
      </h2>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <!-- Photo column -->
        <div class="lg:col-span-4 min-w-0">
          <FormFileUpload
            v-model="form.imageUrl"
            :label="t('menu.productImage')"
            :hint="t('menu.imageHint')"
            :preview-url="resolvedPreviewUrl"
            upload-path="/uploads/product-image"
          />
        </div>

        <!-- Fields column -->
        <div class="lg:col-span-8 min-w-0 grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormInput
            v-model="form.sku"
            :label="t('menu.sku')"
            :placeholder="t('menu.skuPlaceholder')"
            required
          />

          <FormSelect
            v-model="form.categoryId"
            :label="t('menu.category')"
            :options="categoryOptions"
            :placeholder="t('menu.selectCategory')"
            required
          />

          <FormInput
            v-model="form.nameEn"
            :label="t('menu.nameEn')"
            placeholder="e.g. Signature Latte"
            required
          />

          <FormInput
            v-model="form.nameKm"
            :label="t('menu.nameKm')"
            placeholder="ឧ. ឡាតេពិសេស"
          />

          <FormInput
            v-model="form.basePriceUsd"
            :label="t('menu.basePriceUsd')"
            prefix="$"
            type="number"
            step="0.05"
            min="0"
            required
          />

          <div class="flex items-end pb-2">
            <FormCheckbox
              v-model="form.isActive"
              :label="t('common.active')"
              size="sm"
            />
          </div>

          <div class="md:col-span-2">
            <FormTextarea
              v-model="form.description"
              :label="t('menu.description')"
              :rows="2"
              :placeholder="t('menu.descriptionPlaceholder')"
            />
          </div>
        </div>
      </div>
    </section>

    <!-- Variants -->
    <section
      class="rounded-2xl bg-base-100 border border-base-300/80 p-5 flex flex-col gap-4 shadow-xs w-full"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-sm font-bold text-base-content">
          {{ t('menu.variants') }} ({{ variants.length }})
        </h2>
        <div class="flex flex-wrap items-center gap-2">
          <UiButton
            type="button"
            variant="ghost"
            size="xs"
            class="rounded-lg"
            icon="fa-solid fa-wand-magic-sparkles text-[10px]"
            @click="addCoffeePresets"
          >
            {{ t('menu.addCoffeePresets') }}
          </UiButton>
          <UiButton
            type="button"
            variant="primary"
            outline
            size="xs"
            class="rounded-lg"
            icon="fa-solid fa-plus text-[10px]"
            @click="addVariantRow"
          >
            {{ t('menu.addVariant') }}
          </UiButton>
        </div>
      </div>

      <div
        v-if="variants.length === 0"
        class="p-6 text-center text-sm text-base-content/60 border border-dashed border-base-300 rounded-xl"
      >
        {{ t('menu.noVariantsYet') }}
      </div>

      <div v-else class="flex flex-col gap-3">
        <div
          v-for="(variant, idx) in variants"
          :key="idx"
          class="grid grid-cols-1 md:grid-cols-12 gap-3 items-center p-3 rounded-xl bg-base-200/50 border border-base-300/60"
        >
          <div class="md:col-span-4">
            <FormInput
              v-model="variant.nameEn"
              size="sm"
              input-class="bg-base-100"
              :placeholder="t('menu.variantNameEnPlaceholder')"
              required
            />
          </div>
          <div class="md:col-span-3">
            <FormInput
              v-model="variant.nameKm"
              size="sm"
              input-class="bg-base-100"
              :placeholder="t('menu.variantNameKmPlaceholder')"
            />
          </div>
          <div class="md:col-span-2">
            <FormInput
              v-model="variant.priceDeltaUsd"
              size="sm"
              prefix="$"
              type="number"
              step="0.05"
              input-class="bg-base-100 font-mono"
              :aria-label="t('menu.priceDeltaUsd')"
            />
          </div>
          <div class="md:col-span-3 flex items-center justify-end gap-3">
            <FormRadio
              name="defaultVariant"
              size="xs"
              :checked="variant.isDefault"
              :label="t('menu.defaultVariant')"
              @change="setDefaultVariant(idx)"
            />
            <UiButton
              type="button"
              variant="ghost"
              size="xs"
              square
              class="text-error hover:bg-error/10"
              icon="fa-solid fa-trash text-xs"
              :aria-label="t('common.delete')"
              @click="removeVariantRow(idx)"
            />
          </div>
        </div>
      </div>
    </section>

    <!-- Attached Modifier Groups -->
    <section
      class="rounded-2xl bg-base-100 border border-base-300/80 p-5 flex flex-col gap-4 shadow-xs w-full"
    >
      <h2 class="text-sm font-bold text-base-content">
        {{ t('menu.attachedModifiers') }} ({{ selectedModifierGroupIds.length }})
      </h2>

      <div
        v-if="modifierGroups.length === 0"
        class="text-sm text-base-content/60"
      >
        {{ t('menu.noModifiersAvailable') }}
      </div>

      <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        <div
          v-for="group in modifierGroups"
          :key="group.id"
          class="p-3 rounded-xl border transition-colors"
          :class="
            selectedModifierGroupIds.includes(group.id)
              ? 'border-primary bg-primary/5'
              : 'border-base-300/80 bg-base-100 hover:bg-base-200/40'
          "
        >
          <FormCheckbox
            v-model="selectedModifierGroupIds"
            :value="group.id"
            size="sm"
          >
            <span class="flex flex-col">
              <span class="font-medium text-sm text-base-content">
                {{ group.nameEn }}
              </span>
              <span class="text-xs text-base-content/60">
                {{ t('menu.optionsCount', { count: group.options.length }) }}
                ·
                {{ group.isRequired ? t('menu.required') : t('menu.optional') }}
              </span>
            </span>
          </FormCheckbox>
        </div>
      </div>
    </section>

    <div class="flex items-center justify-end gap-2">
      <UiButton
        to="/admin/products"
        variant="ghost"
        size="sm"
        class="rounded-xl"
      >
        {{ t('common.cancel') }}
      </UiButton>
      <UiButton
        type="submit"
        size="sm"
        class="rounded-xl"
        icon="fa-solid fa-check text-xs"
        :loading="submitting"
      >
        {{ t('common.save') }}
      </UiButton>
    </div>
  </form>
</template>
