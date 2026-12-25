<script setup lang="ts">
import { dollarsToCents, type ModifierGroupItem } from '~/types/menu';

interface EditableOption {
  id?: string;
  nameEn: string;
  nameKm: string;
  priceDeltaUsd: string;
  isActive: boolean;
}

const props = defineProps<{
  initialGroup?: ModifierGroupItem | null;
  submitting: boolean;
}>();

const emit = defineEmits<{
  submit: [
    payload: {
      nameEn: string;
      nameKm: string | null;
      isRequired: boolean;
      minSelect: number;
      maxSelect: number;
      sortOrder: number;
      isActive: boolean;
      options: {
        id?: string;
        nameEn: string;
        nameKm: string | null;
        priceDeltaCents: number;
        sortOrder: number;
        isActive: boolean;
      }[];
    },
  ];
}>();

const { t } = useI18n();

const form = reactive({
  nameEn: '',
  nameKm: '',
  isRequired: false,
  minSelect: '0',
  maxSelect: '1',
  sortOrder: '0',
  isActive: true,
});

const options = ref<EditableOption[]>([
  { nameEn: '', nameKm: '', priceDeltaUsd: '0.00', isActive: true },
]);

watch(
  () => props.initialGroup,
  (group) => {
    if (!group) return;
    form.nameEn = group.nameEn;
    form.nameKm = group.nameKm ?? '';
    form.isRequired = group.isRequired;
    form.minSelect = String(group.minSelect);
    form.maxSelect = String(group.maxSelect);
    form.sortOrder = String(group.sortOrder);
    form.isActive = group.isActive;
    options.value = group.options.map((opt) => ({
      id: opt.id,
      nameEn: opt.nameEn,
      nameKm: opt.nameKm ?? '',
      priceDeltaUsd: (opt.priceDeltaCents / 100).toFixed(2),
      isActive: opt.isActive,
    }));
  },
  { immediate: true },
);

watch(
  () => form.isRequired,
  (req) => {
    if (req && Number(form.minSelect) < 1) {
      form.minSelect = '1';
      if (Number(form.maxSelect) < 1) {
        form.maxSelect = '1';
      }
    }
  },
);

/** Appends a new blank option row to the modifier group. */
function addOptionRow() {
  options.value.push({
    nameEn: '',
    nameKm: '',
    priceDeltaUsd: '0.00',
    isActive: true,
  });
}

/** Removes an option row by index. */
function removeOptionRow(index: number) {
  options.value.splice(index, 1);
}

/** Emits the normalized modifier group and options payload. */
function handleSubmit() {
  const validOptions = options.value
    .filter((opt) => opt.nameEn.trim().length > 0)
    .map((opt, idx) => ({
      ...(opt.id ? { id: opt.id } : {}),
      nameEn: opt.nameEn.trim(),
      nameKm: opt.nameKm.trim() || null,
      priceDeltaCents: dollarsToCents(opt.priceDeltaUsd),
      sortOrder: idx + 1,
      isActive: opt.isActive,
    }));

  const minSelect = Math.max(0, Number(form.minSelect) || 0);
  const maxSelect = Math.max(1, Number(form.maxSelect) || 1);

  emit('submit', {
    nameEn: form.nameEn.trim(),
    nameKm: form.nameKm.trim() || null,
    isRequired: form.isRequired,
    minSelect,
    maxSelect: Math.max(minSelect, maxSelect),
    sortOrder: Math.max(0, Number(form.sortOrder) || 0),
    isActive: form.isActive,
    options: validOptions,
  });
}
</script>

<template>
  <form class="flex flex-col gap-5 w-full" @submit.prevent="handleSubmit">
    <!-- Group Settings -->
    <section
      class="rounded-2xl bg-base-100 border border-base-300/80 p-5 flex flex-col gap-4 shadow-xs w-full"
    >
      <h2 class="text-sm font-bold text-base-content">
        {{ t('menu.modifierDetails') }}
      </h2>

      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <FormInput
          v-model="form.nameEn"
          :label="t('menu.nameEn')"
          placeholder="e.g. Sugar Level"
          required
        />

        <FormInput
          v-model="form.nameKm"
          :label="t('menu.nameKm')"
          placeholder="ឧ. កម្រិតស្ករ"
        />

        <FormInput
          v-model="form.minSelect"
          :label="t('menu.minSelect')"
          type="number"
          min="0"
        />

        <FormInput
          v-model="form.maxSelect"
          :label="t('menu.maxSelect')"
          type="number"
          min="1"
        />
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-base-200 items-center">
        <FormCheckbox
          v-model="form.isRequired"
          :label="t('menu.required')"
          size="sm"
        />
        <FormCheckbox
          v-model="form.isActive"
          :label="t('common.active')"
          size="sm"
        />
        <FormInput
          v-model="form.sortOrder"
          :label="t('menu.sortOrder')"
          type="number"
          min="0"
        />
      </div>
    </section>

    <!-- Modifier Options -->
    <section
      class="rounded-2xl bg-base-100 border border-base-300/80 p-5 flex flex-col gap-4 shadow-xs w-full"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-sm font-bold text-base-content">
          {{ t('menu.options') }} ({{ options.length }})
        </h2>
        <UiButton
          type="button"
          variant="primary"
          outline
          size="xs"
          class="rounded-lg"
          icon="fa-solid fa-plus text-[10px]"
          @click="addOptionRow"
        >
          {{ t('menu.addOption') }}
        </UiButton>
      </div>

      <div
        v-if="options.length === 0"
        class="p-6 text-center text-sm text-base-content/60 border border-dashed border-base-300 rounded-xl"
      >
        {{ t('menu.noOptionsYet') }}
      </div>

      <div v-else class="flex flex-col gap-3">
        <div
          v-for="(opt, idx) in options"
          :key="idx"
          class="grid grid-cols-1 md:grid-cols-12 gap-3 items-center p-3 rounded-xl bg-base-200/50 border border-base-300/60"
        >
          <div class="md:col-span-4">
            <FormInput
              v-model="opt.nameEn"
              size="sm"
              input-class="bg-base-100"
              :placeholder="t('menu.optionNameEnPlaceholder')"
              required
            />
          </div>
          <div class="md:col-span-4">
            <FormInput
              v-model="opt.nameKm"
              size="sm"
              input-class="bg-base-100"
              :placeholder="t('menu.optionNameKmPlaceholder')"
            />
          </div>
          <div class="md:col-span-2">
            <FormInput
              v-model="opt.priceDeltaUsd"
              size="sm"
              prefix="$"
              type="number"
              step="0.05"
              input-class="bg-base-100 font-mono"
              :aria-label="t('menu.priceDeltaUsd')"
            />
          </div>
          <div class="md:col-span-2 flex items-center justify-end gap-2">
            <FormToggle
              v-model="opt.isActive"
              size="xs"
              :aria-label="t('common.active')"
            />
            <UiButton
              type="button"
              variant="ghost"
              size="xs"
              square
              class="text-error hover:bg-error/10"
              icon="fa-solid fa-trash text-xs"
              :aria-label="t('common.delete')"
              @click="removeOptionRow(idx)"
            />
          </div>
        </div>
      </div>
    </section>

    <div class="flex items-center justify-end gap-2">
      <UiButton
        to="/admin/modifiers"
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
