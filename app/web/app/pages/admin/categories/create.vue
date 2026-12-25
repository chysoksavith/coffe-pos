<script setup lang="ts">
definePageMeta({
  layout: 'admin',
  middleware: 'admin',
});

const api = useApi();
const toast = useToast();
const { t } = useI18n();

const submitting = ref(false);

/** Creates a new category and returns to the categories list. */
async function handleCreate(payload: {
  nameEn: string;
  nameKm: string | null;
  icon: string | null;
  sortOrder: number;
  isActive: boolean;
}) {
  submitting.value = true;
  try {
    await api('/categories', {
      method: 'POST',
      body: payload,
    });
    toast.success(t('menu.categoryCreated'));
    await navigateTo('/admin/categories');
  } catch (err: unknown) {
    const error = err as { data?: { message?: string } };
    toast.error(error?.data?.message ?? 'Failed to create category');
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-5 w-full">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-base-content">
          {{ t('menu.addCategory') }}
        </h1>
        <p class="text-sm text-base-content/65 mt-0.5">
          {{ t('menu.createCategorySubtitle') }}
        </p>
      </div>

      <UiButton
        to="/admin/categories"
        variant="ghost"
        size="sm"
        icon="fa-solid fa-arrow-left text-xs"
        class="rounded-xl"
      >
        {{ t('menu.backToCategories') }}
      </UiButton>
    </div>

    <AdminCategoryForm :submitting="submitting" @submit="handleCreate" />
  </div>
</template>
