<script setup lang="ts">
import type { ApiResponse } from '~/types/auth';
import type { CategoryItem, ModifierGroupItem } from '~/types/menu';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
  permission: 'menu:manage',
});

const api = useApi();
const toast = useToast();
const { t } = useI18n();

const loading = ref(true);
const submitting = ref(false);
const categories = ref<CategoryItem[]>([]);
const modifierGroups = ref<ModifierGroupItem[]>([]);

/** Loads categories and modifier groups needed by the product form. */
async function loadReferenceData() {
  loading.value = true;
  try {
    const [catRes, modRes] = await Promise.all([
      api<ApiResponse<CategoryItem[]>>('/categories'),
      api<ApiResponse<ModifierGroupItem[]>>('/modifiers'),
    ]);
    categories.value = catRes.data;
    modifierGroups.value = modRes.data;
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    loading.value = false;
  }
}

/** Creates a new catalog product and returns to the products list. */
async function handleCreate(payload: Record<string, unknown>) {
  submitting.value = true;
  try {
    await api('/products', { method: 'POST', body: payload });
    toast.success(t('menu.productCreated'));
    await navigateTo('/admin/products');
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  void loadReferenceData();
});
</script>

<template>
  <div class="flex flex-col gap-5 w-full">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-base-content">
          {{ t('menu.addProduct') }}
        </h1>
        <p class="text-sm text-base-content/65 mt-0.5">
          {{ t('menu.createProductSubtitle') }}
        </p>
      </div>

      <UiButton
        to="/admin/products"
        variant="ghost"
        size="sm"
        icon="fa-solid fa-arrow-left text-xs"
        class="rounded-xl"
      >
        {{ t('menu.backToProducts') }}
      </UiButton>
    </div>

    <div
      v-if="loading"
      class="rounded-2xl bg-base-100 border border-base-300/80 p-10 text-center"
    >
      <span class="loading loading-spinner loading-md text-primary" />
    </div>

    <AdminProductForm
      v-else
      :categories="categories"
      :modifier-groups="modifierGroups"
      :submitting="submitting"
      @submit="handleCreate"
    />
  </div>
</template>
