<script setup lang="ts">
import type { ApiResponse } from '~/types/auth';
import type { CategoryItem } from '~/types/menu';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
  permission: 'menu:read',
});

const api = useApi();
const toast = useToast();
const { hasPermission } = useAuth();
const { t } = useI18n();

const canManage = computed(() => hasPermission('menu:manage'));

const loading = ref(true);
const deleting = ref(false);
const categories = ref<CategoryItem[]>([]);
const categoryToDelete = ref<CategoryItem | null>(null);
const search = ref('');
const statusFilter = ref('');
let searchTimer: ReturnType<typeof setTimeout> | null = null;

watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    void loadCategories();
  }, 300);
});

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer);
});

const statusOptions = computed(() => [
  { label: t('admin.allStatuses'), value: '' },
  { label: t('common.active'), value: 'true' },
  { label: t('common.disabled'), value: 'false' },
]);

/** Fetches menu categories with optional search and active filter. */
async function loadCategories() {
  loading.value = true;
  try {
    const res = await api<ApiResponse<CategoryItem[]>>('/categories', {
      query: {
        ...(search.value.trim() ? { search: search.value.trim() } : {}),
        ...(statusFilter.value ? { isActive: statusFilter.value } : {}),
      },
    });
    categories.value = res.data;
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    loading.value = false;
  }
}

/** Confirms and deletes an unused category. */
async function confirmDelete() {
  if (!categoryToDelete.value) return;
  deleting.value = true;
  try {
    await api(`/categories/${categoryToDelete.value.id}`, { method: 'DELETE' });
    toast.success(t('menu.categoryDeleted'));
    categoryToDelete.value = null;
    await loadCategories();
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    deleting.value = false;
  }
}

onMounted(() => {
  void loadCategories();
});
</script>

<template>
  <div class="flex flex-col gap-5 w-full">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-base-content">
          {{ t('admin.categories') }}
        </h1>
        <p class="text-sm text-base-content/65 mt-0.5">
          {{ t('menu.categoriesSubtitle') }}
        </p>
      </div>

      <UiButton
        v-if="canManage"
        to="/admin/categories/create"
        size="sm"
        icon="fa-solid fa-plus text-xs"
        class="rounded-xl"
      >
        {{ t('menu.addCategory') }}
      </UiButton>
    </div>

    <!-- Filters -->
    <div
      class="flex flex-wrap items-center gap-3 rounded-2xl bg-base-100 border border-base-300/80 p-3.5"
    >
      <div class="flex-1 min-w-[220px]">
        <FormSearchInput
          v-model="search"
          :placeholder="t('menu.searchCategoriesPlaceholder')"
        />
      </div>

      <div class="w-44">
        <FormSelect
          v-model="statusFilter"
          :options="statusOptions"
          size="sm"
          :searchable="false"
          @update:model-value="loadCategories"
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
        v-else-if="categories.length === 0"
        class="p-10 text-center text-sm text-base-content/60"
      >
        {{ t('common.noData') }}
      </div>

      <div v-else class="overflow-x-auto">
        <table class="table table-sm w-full">
          <thead>
            <tr class="bg-base-200/60 text-xs uppercase text-base-content/65">
              <th>{{ t('menu.nameEn') }}</th>
              <th>{{ t('menu.nameKm') }}</th>
              <th>{{ t('menu.sortOrder') }}</th>
              <th>{{ t('admin.products') }}</th>
              <th>{{ t('common.status') }}</th>
              <th v-if="canManage" class="text-right">
                {{ t('common.actions') }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="cat in categories"
              :key="cat.id"
              class="hover:bg-base-200/40"
            >
              <td>
                <div class="flex items-center gap-2.5">
                  <span
                    class="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0"
                  >
                    <i :class="cat.icon || 'fa-solid fa-layer-group'" class="text-xs" />
                  </span>
                  <span class="font-medium text-base-content">{{
                    cat.nameEn
                  }}</span>
                </div>
              </td>
              <td class="text-base-content/75">{{ cat.nameKm || '—' }}</td>
              <td class="font-mono text-xs">{{ cat.sortOrder }}</td>
              <td>
                <span class="badge badge-ghost badge-sm">
                  {{ t('menu.productsCount', { count: cat._count?.products ?? 0 }) }}
                </span>
              </td>
              <td>
                <span
                  class="badge badge-sm"
                  :class="cat.isActive ? 'badge-success badge-soft' : 'badge-ghost'"
                >
                  {{ cat.isActive ? t('common.active') : t('common.disabled') }}
                </span>
              </td>
              <td v-if="canManage" class="text-right">
                <div class="inline-flex items-center gap-1">
                  <UiButton
                    :to="`/admin/categories/${cat.id}`"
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
                    @click="categoryToDelete = cat"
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
      :open="Boolean(categoryToDelete)"
      :title="t('menu.deleteCategoryTitle')"
      :message="
        t('menu.deleteCategoryConfirm', {
          name: categoryToDelete?.nameEn ?? '',
        })
      "
      :confirm-label="t('common.delete')"
      variant="error"
      :loading="deleting"
      @confirm="confirmDelete"
      @cancel="categoryToDelete = null"
    />
  </div>
</template>
