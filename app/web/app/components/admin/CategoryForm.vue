<script setup lang="ts">
import type { CategoryItem } from '~/types/menu';

const props = defineProps<{
  initialCategory?: CategoryItem | null;
  submitting: boolean;
}>();

const emit = defineEmits<{
  submit: [
    payload: {
      nameEn: string;
      nameKm: string | null;
      icon: string | null;
      sortOrder: number;
      isActive: boolean;
    },
  ];
}>();

const { t } = useI18n();

const form = reactive({
  nameEn: '',
  nameKm: '',
  icon: 'fa-solid fa-mug-hot',
  sortOrder: '0',
  isActive: true,
});

watch(
  () => props.initialCategory,
  (cat) => {
    if (!cat) return;
    form.nameEn = cat.nameEn;
    form.nameKm = cat.nameKm ?? '';
    form.icon = cat.icon ?? '';
    form.sortOrder = String(cat.sortOrder);
    form.isActive = cat.isActive;
  },
  { immediate: true },
);

/** Emits the validated category payload to the parent page. */
function handleSubmit() {
  emit('submit', {
    nameEn: form.nameEn.trim(),
    nameKm: form.nameKm.trim() || null,
    icon: form.icon.trim() || null,
    sortOrder: Math.max(0, Number(form.sortOrder) || 0),
    isActive: form.isActive,
  });
}
</script>

<template>
  <form class="flex flex-col gap-5 w-full" @submit.prevent="handleSubmit">
    <section
      class="rounded-2xl bg-base-100 border border-base-300/80 p-5 flex flex-col gap-4 shadow-xs w-full"
    >
      <h2 class="text-sm font-bold text-base-content">
        {{ t('menu.categoryDetails') }}
      </h2>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FormInput
          v-model="form.nameEn"
          :label="t('menu.nameEn')"
          placeholder="e.g. Espresso & Coffee"
          required
        />

        <FormInput
          v-model="form.nameKm"
          :label="t('menu.nameKm')"
          placeholder="ឧ. អេសប្រេសសូ និង កាហ្វេ"
        />

        <div class="flex items-end gap-3">
          <div class="flex-1">
            <FormInput
              v-model="form.icon"
              :label="t('menu.icon')"
              :placeholder="t('menu.iconPlaceholder')"
            />
          </div>
          <div
            class="h-10 w-10 mb-0.5 rounded-xl bg-base-200 border border-base-300 flex items-center justify-center text-primary shrink-0"
          >
            <i :class="form.icon || 'fa-solid fa-layer-group'" />
          </div>
        </div>

        <FormInput
          v-model="form.sortOrder"
          :label="t('menu.sortOrder')"
          type="number"
          min="0"
        />
      </div>

      <div class="pt-3 border-t border-base-200">
        <FormCheckbox
          v-model="form.isActive"
          :label="t('common.active')"
          size="sm"
        />
      </div>
    </section>

    <div class="flex items-center justify-end gap-2">
      <UiButton
        to="/admin/categories"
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
