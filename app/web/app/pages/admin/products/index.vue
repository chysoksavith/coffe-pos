<script setup lang="ts">
import type { ApiResponse } from '~/types/auth';
import {
  formatCentsUsd,
  resolveUploadUrl,
  type CategoryItem,
  type ProductItem,
} from '~/types/menu';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
  permission: 'menu:read',
});

const api = useApi();
const toast = useToast();
const config = useRuntimeConfig();
const { hasPermission } = useAuth();
const { t } = useI18n();

const canManage = computed(() => hasPermission('menu:manage'));

const loading = ref(true);
const deleting = ref(false);
const products = ref<ProductItem[]>([]);
const categories = ref<CategoryItem[]>([]);
const productToDelete = ref<ProductItem | null>(null);
const search = ref('');
const categoryFilter = ref('');
const statusFilter = ref('');
let searchTimer: ReturnType<typeof setTimeout> | null = null;

watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    void loadProducts();
  }, 300);
});

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer);
});

const categoryOptions = computed(() => [
  { label: t('menu.allCategories'), value: '' },
  ...categories.value.map((cat) => ({ label: cat.nameEn, value: cat.id })),
]);

const statusOptions = computed(() => [
  { label: t('admin.allStatuses'), value: '' },
  { label: t('common.active'), value: 'true' },
  { label: t('common.disabled'), value: 'false' },
]);

/** Loads categories for the filter dropdown. */
async function loadCategories() {
  try {
    const res = await api<ApiResponse<CategoryItem[]>>('/categories');
    categories.value = res.data;
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  }
}

/** Loads catalog products matching active filters. */
async function loadProducts() {
  loading.value = true;
  try {
    const res = await api<ApiResponse<ProductItem[]>>('/products', {
      query: {
        page: 1,
        limit: 50,
        ...(search.value.trim() ? { search: search.value.trim() } : {}),
        ...(categoryFilter.value ? { categoryId: categoryFilter.value } : {}),
        ...(statusFilter.value ? { isActive: statusFilter.value } : {}),
      },
    });
    products.value = res.data;
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    loading.value = false;
  }
}

/** Confirms and deletes the selected product. */
async function confirmDelete() {
  if (!productToDelete.value) return;
  deleting.value = true;
  try {
    await api(`/products/${productToDelete.value.id}`, { method: 'DELETE' });
    toast.success(t('menu.productDeleted'));
    productToDelete.value = null;
    await loadProducts();
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    deleting.value = false;
  }
}

/** Resolves a product thumbnail URL against the API base URL. */
function thumbUrl(imageUrl: string | null) {
  return resolveUploadUrl(imageUrl, String(config.public.apiBase));
}

onMounted(async () => {
  await Promise.all([loadCategories(), loadProducts()]);
});
</script>

<template>
  <div class="flex flex-col gap-5 w-full">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-base-content">
          {{ t('admin.products') }}
        </h1>
        <p class="text-sm text-base-content/65 mt-0.5">
          {{ t('menu.productsSubtitle') }}
        </p>
      </div>

      <UiButton
        v-if="canManage"
        to="/admin/products/create"
        size="sm"
        icon="fa-solid fa-plus text-xs"
        class="rounded-xl"
      >
        {{ t('menu.addProduct') }}
      </UiButton>
    </div>

    <!-- Filters -->
    <div
      class="flex flex-wrap items-center gap-3 rounded-2xl bg-base-100 border border-base-300/80 p-3.5"
    >
      <div class="flex-1 min-w-[220px]">
        <FormSearchInput
          v-model="search"
          :placeholder="t('menu.searchProductsPlaceholder')"
        />
      </div>

      <div class="w-52">
        <FormSelect
          v-model="categoryFilter"
          :options="categoryOptions"
          size="sm"
          @update:model-value="loadProducts"
        />
      </div>

      <div class="w-40">
        <FormSelect
          v-model="statusFilter"
          :options="statusOptions"
          size="sm"
          :searchable="false"
          @update:model-value="loadProducts"
        />
      </div>
    </div>

    <!-- Table -->
    <div
      class="rounded-2xl bg-base-100 border border-base-300/80 overflow-hidden w-full"
    >
      <div v-if="loading" class="p-10 text-center text-base-content/60">
        <span class="loading loading-spinner loading-md text-primary" />
      </div>

      <div
        v-else-if="products.length === 0"
        class="p-10 text-center text-sm text-base-content/60"
      >
        {{ t('common.noData') }}
      </div>

      <div v-else class="overflow-x-auto">
        <table class="table table-sm w-full">
          <thead>
            <tr class="bg-base-200/60 text-xs uppercase text-base-content/65">
              <th>{{ t('admin.products') }}</th>
              <th>{{ t('menu.sku') }}</th>
              <th>{{ t('menu.category') }}</th>
              <th>{{ t('menu.basePriceUsd') }}</th>
              <th>{{ t('menu.variants') }}</th>
              <th>{{ t('common.status') }}</th>
              <th v-if="canManage" class="text-right">
                {{ t('common.actions') }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="product in products"
              :key="product.id"
              class="hover:bg-base-200/40"
            >
              <td>
                <div class="flex items-center gap-3">
                  <div
                    class="h-10 w-10 rounded-xl bg-base-200 border border-base-300/80 overflow-hidden flex items-center justify-center shrink-0"
                  >
                    <img
                      v-if="thumbUrl(product.imageUrl)"
                      :src="thumbUrl(product.imageUrl)!"
                      :alt="product.nameEn"
                      class="w-full h-full object-cover"
                    />
                    <i
                      v-else
                      class="fa-solid fa-mug-hot text-sm text-primary/60"
                    />
                  </div>
                  <div class="min-w-0">
                    <div class="font-medium text-base-content truncate">
                      {{ product.nameEn }}
                    </div>
                    <div
                      v-if="product.nameKm"
                      class="text-xs text-base-content/60 truncate"
                    >
                      {{ product.nameKm }}
                    </div>
                  </div>
                </div>
              </td>
              <td class="font-mono text-xs text-base-content/75">
                {{ product.sku }}
              </td>
              <td>
                <span class="badge badge-ghost badge-sm">
                  {{ product.category.nameEn }}
                </span>
              </td>
              <td class="font-mono font-semibold text-base-content">
                {{ formatCentsUsd(product.basePriceCents) }}
              </td>
              <td>
                <div class="flex flex-wrap gap-1">
                  <span
                    v-if="product.variants.length > 0"
                    class="badge badge-ghost badge-xs"
                  >
                    {{ t('menu.variantsCount', { count: product.variants.length }) }}
                  </span>
                  <span
                    v-if="product.modifierGroups.length > 0"
                    class="badge badge-primary badge-soft badge-xs"
                  >
                    {{ product.modifierGroups.length }} {{ t('admin.modifiers') }}
                  </span>
                </div>
              </td>
              <td>
                <span
                  class="badge badge-sm"
                  :class="product.isActive ? 'badge-success badge-soft' : 'badge-ghost'"
                >
                  {{ product.isActive ? t('common.active') : t('common.disabled') }}
                </span>
              </td>
              <td v-if="canManage" class="text-right">
                <div class="inline-flex items-center gap-1">
                  <UiButton
                    :to="`/admin/products/${product.id}`"
                    variant="ghost"
                    size="xs"
                    class="rounded-lg"
                    icon="fa-solid fa-pen-to-square text-xs"
                  >
                    {{ t('common.edit') }}
                  </UiButton>
                  <UiButton
                    variant="ghost"
                    size="xs"
                    class="rounded-lg text-error hover:bg-error/10"
                    icon="fa-solid fa-trash text-xs"
                    @click="productToDelete = product"
                  >
                    {{ t('common.delete') }}
                  </UiButton>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <UiConfirmModal
      :open="Boolean(productToDelete)"
      :title="t('menu.deleteProductTitle')"
      :message="
        t('menu.deleteProductConfirm', {
          name: productToDelete?.nameEn ?? '',
        })
      "
      :confirm-label="t('common.delete')"
      variant="error"
      :loading="deleting"
      @confirm="confirmDelete"
      @cancel="productToDelete = null"
    />
  </div>
</template>
