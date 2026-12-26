<script setup lang="ts">
import type { ApiResponse } from '~/types/auth';
import {
  dollarsToCents,
  formatCentsUsd,
  resolveUploadUrl,
  type BranchMenuItem,
  type BranchMenuResponse,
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
const { activeBranch, branches, loadBranches } = useActiveBranch();
const { t } = useI18n();

const canManage = computed(() => hasPermission('branch_menu:manage'));

const loading = ref(true);
const savingIds = ref<Record<string, boolean>>({});
const menuData = ref<BranchMenuResponse | null>(null);
const priceDrafts = ref<Record<string, string>>({});
const search = ref('');
const categoryFilter = ref('');
let searchTimer: ReturnType<typeof setTimeout> | null = null;

watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    void loadBranchMenu();
  }, 300);
});

watch(
  () => activeBranch.value?.id,
  (branchId) => {
    if (branchId) {
      void loadBranchMenu();
    }
  },
);

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer);
});

const categoryOptions = computed(() => [
  { label: t('menu.allCategories'), value: '' },
  ...(menuData.value?.categories ?? []).map((cat) => ({
    label: cat.nameEn,
    value: cat.id,
  })),
]);

/** Loads the merged menu and per-branch overrides for the currently active branch. */
async function loadBranchMenu() {
  const branchId = activeBranch.value?.id;
  if (!branchId) {
    menuData.value = null;
    loading.value = false;
    return;
  }

  loading.value = true;
  try {
    const res = await api<ApiResponse<BranchMenuResponse>>(
      `/branches/${branchId}/menu`,
      {
        query: {
          includeInactive: 'false',
          ...(search.value.trim() ? { search: search.value.trim() } : {}),
          ...(categoryFilter.value ? { categoryId: categoryFilter.value } : {}),
        },
      },
    );
    menuData.value = res.data;
    const drafts: Record<string, string> = {};
    for (const item of res.data.items) {
      drafts[item.id] =
        item.priceCentsOverride !== null
          ? (item.priceCentsOverride / 100).toFixed(2)
          : '';
    }
    priceDrafts.value = drafts;
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    loading.value = false;
  }
}

/** Saves an availability, out-of-stock, or price override change for one product in the active branch. */
async function saveOverride(
  item: BranchMenuItem,
  patch: {
    isAvailable?: boolean;
    outOfStock?: boolean;
    priceCentsOverride?: number | null;
  },
) {
  const branchId = activeBranch.value?.id;
  if (!branchId) return;

  savingIds.value[item.id] = true;
  try {
    const res = await api<
      ApiResponse<{
        isAvailable: boolean;
        outOfStock: boolean;
        priceCentsOverride: number | null;
        effectivePriceCents: number;
      }>
    >(`/branches/${branchId}/products/${item.id}`, {
      method: 'PATCH',
      body: patch,
    });
    item.isAvailable = res.data.isAvailable;
    item.outOfStock = res.data.outOfStock;
    item.priceCentsOverride = res.data.priceCentsOverride;
    item.effectivePriceCents = res.data.effectivePriceCents;
    item.hasOverride = true;
    priceDrafts.value[item.id] =
      res.data.priceCentsOverride !== null
        ? (res.data.priceCentsOverride / 100).toFixed(2)
        : '';
    toast.success(t('menu.overrideSaved'));
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    savingIds.value[item.id] = false;
  }
}

/** Persists the edited price override draft for a product (blank clears override). */
async function handlePriceBlur(item: BranchMenuItem) {
  const raw = String(priceDrafts.value[item.id] ?? '').trim();
  const nextCents = raw === '' ? null : Math.max(0, dollarsToCents(raw));
  if (nextCents === item.priceCentsOverride) return;
  await saveOverride(item, { priceCentsOverride: nextCents });
}

/** Resolves product thumbnail against API origin. */
function thumbUrl(imageUrl: string | null) {
  return resolveUploadUrl(imageUrl, String(config.public.apiBase));
}

onMounted(async () => {
  if (branches.value.length === 0) {
    await loadBranches();
  }
  void loadBranchMenu();
});
</script>

<template>
  <div class="flex flex-col gap-5 w-full">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-base-content">
          {{ t('admin.branchMenu') }}
        </h1>
        <p class="text-sm text-base-content/65 mt-0.5">
          {{ t('menu.branchMenuSubtitle') }}
        </p>
      </div>

      <div
        v-if="activeBranch"
        class="inline-flex items-center gap-2 rounded-xl bg-primary/10 text-primary px-3.5 py-2 text-xs font-medium"
      >
        <i class="fa-solid fa-store" />
        <span>{{ t('menu.activeBranchLabel') }}</span>
        <span class="font-bold">{{ activeBranch.code }} — {{ activeBranch.name }}</span>
      </div>
    </div>

    <div
      v-if="!activeBranch"
      class="rounded-2xl bg-base-100 border border-base-300/80 p-10 text-center text-sm text-base-content/65"
    >
      {{ t('menu.noActiveBranch') }}
    </div>

    <template v-else>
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
            @update:model-value="loadBranchMenu"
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
          v-else-if="!menuData || menuData.items.length === 0"
          class="p-10 text-center text-sm text-base-content/60"
        >
          {{ t('common.noData') }}
        </div>

        <div v-else class="overflow-x-auto">
          <table class="table table-sm w-full">
            <thead>
              <tr class="bg-base-200/60 text-xs uppercase text-base-content/65">
                <th>{{ t('admin.products') }}</th>
                <th>{{ t('menu.category') }}</th>
                <th>{{ t('menu.catalogPrice') }}</th>
                <th>{{ t('menu.branchPriceOverride') }}</th>
                <th>{{ t('menu.effectivePrice') }}</th>
                <th>{{ t('menu.available') }}</th>
                <th>{{ t('menu.outOfStock') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="item in menuData.items"
                :key="item.id"
                class="hover:bg-base-200/40"
              >
                <td>
                  <div class="flex items-center gap-3">
                    <div
                      class="h-9 w-9 rounded-lg bg-base-200 border border-base-300/80 overflow-hidden flex items-center justify-center shrink-0"
                    >
                      <img
                        v-if="thumbUrl(item.imageUrl)"
                        :src="thumbUrl(item.imageUrl)!"
                        :alt="item.nameEn"
                        class="w-full h-full object-cover"
                      />
                      <i
                        v-else
                        class="fa-solid fa-mug-hot text-xs text-primary/60"
                      />
                    </div>
                    <div class="min-w-0">
                      <div class="font-medium text-base-content truncate">
                        {{ item.nameEn }}
                      </div>
                      <div class="text-xs font-mono text-base-content/55">
                        {{ item.sku }}
                      </div>
                    </div>
                  </div>
                </td>
                <td>
                  <span class="badge badge-ghost badge-sm">
                    {{ item.category.nameEn }}
                  </span>
                </td>
                <td class="font-mono text-xs text-base-content/70">
                  {{ formatCentsUsd(item.basePriceCents) }}
                </td>
                <td>
                  <div class="flex items-center gap-1.5">
                    <div class="w-28">
                      <FormInput
                        v-model="priceDrafts[item.id]"
                        size="xs"
                        prefix="$"
                        type="number"
                        step="0.05"
                        min="0"
                        input-class="bg-base-100 font-mono"
                        :placeholder="(item.basePriceCents / 100).toFixed(2)"
                        :disabled="!canManage || savingIds[item.id]"
                        @blur="handlePriceBlur(item)"
                        @keydown.enter="handlePriceBlur(item)"
                      />
                    </div>
                    <UiButton
                      v-if="canManage && item.priceCentsOverride !== null"
                      type="button"
                      variant="ghost"
                      size="xs"
                      class="rounded-lg text-base-content/60 hover:text-base-content"
                      :disabled="savingIds[item.id]"
                      @click="saveOverride(item, { priceCentsOverride: null })"
                    >
                      {{ t('menu.clearOverride') }}
                    </UiButton>
                  </div>
                </td>
                <td class="font-mono font-semibold">
                  <span
                    :class="
                      item.priceCentsOverride !== null
                        ? 'text-primary'
                        : 'text-base-content'
                    "
                  >
                    {{ formatCentsUsd(item.effectivePriceCents) }}
                  </span>
                </td>
                <td>
                  <FormToggle
                    :model-value="item.isAvailable"
                    size="sm"
                    variant="success"
                    :disabled="!canManage || savingIds[item.id]"
                    @update:model-value="
                      saveOverride(item, { isAvailable: $event })
                    "
                  />
                </td>
                <td>
                  <FormToggle
                    :model-value="item.outOfStock"
                    size="sm"
                    variant="error"
                    :disabled="!canManage || savingIds[item.id]"
                    @update:model-value="
                      saveOverride(item, { outOfStock: $event })
                    "
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>
