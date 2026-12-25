<script setup lang="ts">
import type { ApiResponse, BranchItem } from '~/types/auth';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
});

const api = useApi();
const toast = useToast();
const { hasPermission } = useAuth();
const { loadBranches: refreshActiveBranches } = useActiveBranch();
const { t } = useI18n();

const canCreateBranch = computed(() => hasPermission('branch:manage_all'));
const canManageBranch = computed(() => hasPermission('branch:manage'));

const loading = ref(true);
const deleting = ref(false);
const branches = ref<BranchItem[]>([]);
const branchToDelete = ref<BranchItem | null>(null);
const search = ref('');
const statusFilter = ref('');
let searchTimer: ReturnType<typeof setTimeout> | null = null;

watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    void loadBranches();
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

/** Loads branches scoped to the authenticated user's access. */
async function loadBranches() {
  loading.value = true;
  try {
    const res = await api<ApiResponse<BranchItem[]>>('/branches', {
      query: {
        page: 1,
        limit: 50,
        ...(search.value.trim() ? { search: search.value.trim() } : {}),
        ...(statusFilter.value ? { isActive: statusFilter.value } : {}),
      },
    });
    branches.value = res.data;
  } finally {
    loading.value = false;
  }
}

/** Confirms and deletes the selected unassigned branch. */
async function confirmDeleteBranch() {
  if (!branchToDelete.value) return;
  deleting.value = true;
  try {
    await api(`/branches/${branchToDelete.value.id}`, { method: 'DELETE' });
    toast.success(t('admin.branchDeleted'));
    branchToDelete.value = null;
    await Promise.all([loadBranches(), refreshActiveBranches()]);
  } catch (err: unknown) {
    const error = err as { data?: { message?: string } };
    toast.error(error?.data?.message ?? 'Failed to delete branch');
  } finally {
    deleting.value = false;
  }
}

/** Formats basis points (e.g. 1000) into a clean percentage label (e.g. 10%). */
function formatTax(bps: number): string {
  return `${(bps / 100).toFixed(2).replace(/\.00$/, '')}%`;
}

onMounted(() => {
  void loadBranches();
});
</script>

<template>
  <div class="flex flex-col gap-5 w-full">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-base-content">
          {{ t('admin.branches') }}
        </h1>
        <p class="text-sm text-base-content/65 mt-0.5">
          {{ t('admin.branchesSubtitle') }}
        </p>
      </div>

      <UiButton
        v-if="canCreateBranch"
        to="/admin/branches/create"
        size="sm"
        icon="fa-solid fa-plus text-xs"
        class="rounded-xl"
      >
        {{ t('admin.addBranch') }}
      </UiButton>
    </div>

    <!-- Filters -->
    <div
      class="flex flex-wrap items-center gap-3 rounded-2xl bg-base-100 border border-base-300/80 p-3.5"
    >
      <div class="relative flex-1 min-w-[220px]">
        <i
          class="fa-solid fa-magnifying-glass text-xs text-base-content/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
        />
        <input
          v-model="search"
          type="text"
          :placeholder="t('admin.searchBranchesPlaceholder')"
          class="input input-sm w-full pl-8 pr-8"
        />
        <button
          v-if="search"
          type="button"
          :aria-label="t('common.clearSelection')"
          class="absolute right-2.5 top-1/2 -translate-y-1/2 text-base-content/45 hover:text-base-content transition-colors cursor-pointer"
          @click="search = ''"
        >
          <i class="fa-solid fa-xmark text-xs" />
        </button>
      </div>
      <div class="w-44">
        <FormSelect
          v-model="statusFilter"
          :options="statusOptions"
          :placeholder="t('admin.allStatuses')"
          :searchable="false"
          size="sm"
          clearable
          @update:model-value="loadBranches"
        />
      </div>
    </div>

    <!-- Table -->
    <div
      class="rounded-2xl bg-base-100 border border-base-300/80 overflow-x-auto"
    >
      <table class="table table-sm">
        <thead>
          <tr>
            <th>{{ t('admin.branchCode') }}</th>
            <th>{{ t('admin.branchName') }}</th>
            <th>{{ t('admin.branchCurrency') }}</th>
            <th>{{ t('admin.branchExchangeRate') }}</th>
            <th>{{ t('admin.branchTaxRateBps') }}</th>
            <th>{{ t('admin.users') }}</th>
            <th>{{ t('common.active') }}</th>
            <th v-if="canManageBranch" class="text-right">
              {{ t('common.actions') }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading">
            <td
              :colspan="canManageBranch ? 8 : 7"
              class="text-center py-8 text-base-content/60"
            >
              <span class="loading loading-spinner loading-sm mr-2" />
              {{ t('common.loading') }}
            </td>
          </tr>
          <tr v-else-if="branches.length === 0">
            <td
              :colspan="canManageBranch ? 8 : 7"
              class="text-center py-8 text-base-content/60"
            >
              {{ t('common.noData') }}
            </td>
          </tr>
          <tr v-for="branch in branches" v-else :key="branch.id">
            <td>
              <span class="badge badge-sm badge-ghost font-mono font-semibold">
                {{ branch.code }}
              </span>
            </td>
            <td>
              <div class="font-medium text-base-content">{{ branch.name }}</div>
              <div
                v-if="branch.address || branch.phone"
                class="text-xs text-base-content/55 truncate max-w-xs"
              >
                {{ [branch.phone, branch.address].filter(Boolean).join(' · ') }}
              </div>
            </td>
            <td>
              <span class="badge badge-xs badge-primary badge-soft">
                {{ branch.currency }}
              </span>
            </td>
            <td class="font-mono text-xs text-base-content/80">
              {{ branch.exchangeRateKhr.toLocaleString() }} ៛
            </td>
            <td class="font-mono text-xs text-base-content/80">
              {{ formatTax(branch.taxRateBps) }}
            </td>
            <td class="text-xs text-base-content/75">
              {{ t('admin.staffCount', { count: branch._count.users }) }}
            </td>
            <td>
              <span
                class="badge badge-sm"
                :class="branch.isActive ? 'badge-success' : 'badge-error'"
              >
                {{ branch.isActive ? t('common.active') : t('common.disabled') }}
              </span>
            </td>
            <td v-if="canManageBranch" class="text-right">
              <div class="inline-flex items-center gap-1">
                <UiButton
                  :to="`/admin/branches/${branch.id}`"
                  variant="ghost"
                  size="xs"
                  icon="fa-solid fa-pen text-[10px]"
                >
                  {{ t('common.edit') }}
                </UiButton>
                <UiButton
                  v-if="branch._count.users === 0"
                  variant="ghost"
                  size="xs"
                  class="text-error"
                  icon="fa-solid fa-trash text-[10px]"
                  @click="branchToDelete = branch"
                />
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <UiConfirmModal
      :open="Boolean(branchToDelete)"
      :title="t('admin.deleteBranchTitle')"
      :message="
        t('admin.deleteBranchConfirm', { name: branchToDelete?.name ?? '' })
      "
      :loading="deleting"
      @cancel="branchToDelete = null"
      @confirm="confirmDeleteBranch"
    />
  </div>
</template>
