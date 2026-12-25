<script setup lang="ts">
import type { ApiResponse } from '~/types/auth';
import type {
  CategoryItem,
  ModifierGroupItem,
  ProductItem,
} from '~/types/menu';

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
const product = ref<ProductItem | null>(null);
const categories = ref<CategoryItem[]>([]);
const modifierGroups = ref<ModifierGroupItem[]>([]);

/** Loads the target product alongside categories and modifier groups. */
async function loadData() {
  loading.value = true;
  try {
    const [prodRes, catRes, modRes] = await Promise.all([
      api<ApiResponse<ProductItem>>(`/products/${route.params.id}`),
      api<ApiResponse<CategoryItem[]>>('/categories'),
      api<ApiResponse<ModifierGroupItem[]>>('/modifiers'),
    ]);
    product.value = prodRes.data;
    categories.value = catRes.data;
    modifierGroups.value = modRes.data;
  } catch (err: unknown) {
    const error = err as { data?: { message?: string } };
    toast.error(error?.data?.message ?? 'Product not found');
    await navigateTo('/admin/products');
  } finally {
    loading.value = false;
  }
}

/** Saves updates to the catalog product. */
async function handleUpdate(payload: Record<string, unknown>) {
  submitting.value = true;
  try {
    await api(`/products/${route.params.id}`, {
      method: 'PATCH',
      body: payload,
    });
    toast.success(t('menu.productUpdated'));
    await navigateTo('/admin/products');
  } catch (err: unknown) {
    const error = err as { data?: { message?: string } };
    toast.error(error?.data?.message ?? 'Failed to update product');
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  void loadData();
});
</script>

<template>
  <div class="flex flex-col gap-5 w-full">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-base-content">
          {{ t('menu.editProduct') }}
        </h1>
        <p class="text-sm text-base-content/65 mt-0.5">
          {{ t('menu.editProductSubtitle') }}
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
      :initial-product="product"
      :categories="categories"
      :modifier-groups="modifierGroups"
      :submitting="submitting"
      @submit="handleUpdate"
    />
  </div>
</template>
