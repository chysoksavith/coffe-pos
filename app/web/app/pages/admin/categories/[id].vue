<script setup lang="ts">
import type { ApiResponse } from '~/types/auth';
import type { CategoryItem } from '~/types/menu';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
});

const route = useRoute();
const api = useApi();
const toast = useToast();
const { t } = useI18n();

const loading = ref(true);
const submitting = ref(false);
const category = ref<CategoryItem | null>(null);

/** Loads the target category by route ID. */
async function loadCategory() {
  loading.value = true;
  try {
    const res = await api<ApiResponse<CategoryItem>>(
      `/categories/${route.params.id}`,
    );
    category.value = res.data;
  } catch (err: unknown) {
    const error = err as { data?: { message?: string } };
    toast.error(error?.data?.message ?? 'Category not found');
    await navigateTo('/admin/categories');
  } finally {
    loading.value = false;
  }
}

/** Saves updates to the category and navigates back. */
async function handleUpdate(payload: {
  nameEn: string;
  nameKm: string | null;
  icon: string | null;
  sortOrder: number;
  isActive: boolean;
}) {
  submitting.value = true;
  try {
    await api(`/categories/${route.params.id}`, {
      method: 'PATCH',
      body: payload,
    });
    toast.success(t('menu.categoryUpdated'));
    await navigateTo('/admin/categories');
  } catch (err: unknown) {
    const error = err as { data?: { message?: string } };
    toast.error(error?.data?.message ?? 'Failed to update category');
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  void loadCategory();
});
</script>

<template>
  <div class="flex flex-col gap-5 w-full">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-base-content">
          {{ t('menu.editCategory') }}
        </h1>
        <p class="text-sm text-base-content/65 mt-0.5">
          {{ t('menu.editCategorySubtitle') }}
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

    <div
      v-if="loading"
      class="rounded-2xl bg-base-100 border border-base-300/80 p-10 text-center"
    >
      <span class="loading loading-spinner loading-md text-primary" />
    </div>

    <AdminCategoryForm
      v-else
      :initial-category="category"
      :submitting="submitting"
      @submit="handleUpdate"
    />
  </div>
</template>
