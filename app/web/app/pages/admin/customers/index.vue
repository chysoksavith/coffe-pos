<script setup lang="ts">
import type { ApiResponse, PaginationMeta } from '~/types/auth';
import type { CustomerItem } from '~/types/customer';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
  permission: 'customer:read',
});

const api = useApi();
const toast = useToast();
const { hasPermission } = useAuth();
const { t } = useI18n();

const canManage = computed(() => hasPermission('customer:manage'));

const loading = ref(true);
const deleting = ref(false);
const customers = ref<CustomerItem[]>([]);
const meta = ref<PaginationMeta | null>(null);
const customerToDelete = ref<CustomerItem | null>(null);
const search = ref('');
const statusFilter = ref('');
const page = ref(1);
let searchTimer: ReturnType<typeof setTimeout> | null = null;

watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    page.value = 1;
    void loadCustomers();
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

/** Fetches paginated customers with optional search and active filter. */
async function loadCustomers() {
  loading.value = true;
  try {
    const res = await api<ApiResponse<CustomerItem[]>>('/customers', {
      query: {
        page: page.value,
        limit: 20,
        ...(search.value.trim() ? { search: search.value.trim() } : {}),
        ...(statusFilter.value ? { isActive: statusFilter.value } : {}),
      },
    });
    customers.value = res.data ?? [];
    meta.value = res.meta ?? null;
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    loading.value = false;
  }
}

/** Handles status filter changes and resets to page 1. */
function handleStatusChange() {
  page.value = 1;
  void loadCustomers();
}

/** Navigates to the previous or next pagination page. */
function goToPage(nextPage: number) {
  page.value = nextPage;
  void loadCustomers();
}

/** Confirms and deletes the selected non-Walk-In customer. */
async function confirmDelete() {
  if (!customerToDelete.value) return;
  deleting.value = true;
  try {
    await api(`/customers/${customerToDelete.value.id}`, { method: 'DELETE' });
    toast.success(t('customers.customerDeleted'));
    customerToDelete.value = null;
    await loadCustomers();
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    deleting.value = false;
  }
}

onMounted(() => {
  void loadCustomers();
});
</script>

<template>
  <div class="flex flex-col gap-5 w-full">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-base-content">
          {{ t('admin.customers') }}
        </h1>
        <p class="text-sm text-base-content/65 mt-0.5">
          {{ t('customers.subtitle') }}
        </p>
      </div>

      <UiButton
        v-if="canManage"
        to="/admin/customers/create"
        size="sm"
        icon="fa-solid fa-plus text-xs"
        class="rounded-xl"
      >
        {{ t('customers.addCustomer') }}
      </UiButton>
    </div>

    <!-- Filters -->
    <div
      class="flex flex-wrap items-center gap-3 rounded-2xl bg-base-100 border border-base-300/80 p-3.5"
    >
      <div class="flex-1 min-w-[220px]">
        <FormSearchInput
          v-model="search"
          :placeholder="t('customers.searchPlaceholder')"
        />
      </div>

      <div class="w-44">
        <FormSelect
          v-model="statusFilter"
          :options="statusOptions"
          :searchable="false"
          size="sm"
          clearable
          @update:model-value="handleStatusChange"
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
            <th>{{ t('customers.code') }}</th>
            <th>{{ t('customers.name') }}</th>
            <th>{{ t('customers.phone') }}</th>
            <th>{{ t('customers.registeredBranch') }}</th>
            <th>{{ t('customers.pointsBalance') }}</th>
            <th>{{ t('common.status') }}</th>
            <th v-if="canManage" class="text-right">{{ t('common.actions') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading">
            <td :colspan="canManage ? 7 : 6" class="py-10 text-center">
              <span class="loading loading-spinner loading-sm text-primary" />
            </td>
          </tr>
          <tr v-else-if="!customers.length">
            <td
              :colspan="canManage ? 7 : 6"
              class="py-10 text-center text-sm text-base-content/60"
            >
              {{ t('customers.empty') }}
            </td>
          </tr>
          <tr v-for="customer in customers" v-else :key="customer.id">
            <td class="font-mono text-xs font-semibold">
              {{ customer.code }}
            </td>
            <td>
              <div class="flex items-center gap-2">
                <span class="font-medium text-base-content">
                  {{ customer.name }}
                </span>
                <span
                  v-if="customer.isWalkIn"
                  class="badge badge-soft badge-info badge-xs font-medium"
                >
                  {{ t('customers.walkInBadge') }}
                </span>
              </div>
              <div v-if="customer.email" class="text-xs text-base-content/60">
                {{ customer.email }}
              </div>
            </td>
            <td class="text-sm text-base-content/80 tabular-nums">
              {{ customer.phone || '—' }}
            </td>
            <td class="text-sm text-base-content/80">
              {{
                customer.registeredBranch
                  ? `${customer.registeredBranch.name} (${customer.registeredBranch.code})`
                  : '—'
              }}
            </td>
            <td>
              <span
                class="inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums"
              >
                <i class="fa-solid fa-star text-warning text-xs" />
                {{ customer.pointsBalance }}
              </span>
            </td>
            <td>
              <span
                class="badge badge-soft badge-sm font-medium"
                :class="customer.isActive ? 'badge-success' : 'badge-ghost'"
              >
                {{
                  customer.isActive ? t('common.active') : t('common.disabled')
                }}
              </span>
            </td>
            <td v-if="canManage" class="text-right">
              <div class="inline-flex items-center gap-1">
                <UiButton
                  :to="`/admin/customers/${customer.id}`"
                  variant="ghost"
                  size="xs"
                  icon="fa-solid fa-pen text-[11px]"
                  class="rounded-lg"
                >
                  {{ t('common.edit') }}
                </UiButton>
                <UiButton
                  v-if="!customer.isWalkIn"
                  variant="ghost"
                  size="xs"
                  icon="fa-solid fa-trash text-[11px] text-error"
                  class="rounded-lg text-error"
                  @click="customerToDelete = customer"
                >
                  {{ t('common.delete') }}
                </UiButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Pagination -->
    <div
      v-if="meta && meta.totalPages > 1"
      class="flex items-center justify-between text-xs text-base-content/70"
    >
      <span>
        {{ t('common.page') }} {{ meta.page }} / {{ meta.totalPages }}
        ({{ meta.total }})
      </span>
      <div class="flex items-center gap-1.5">
        <UiButton
          variant="outline"
          size="xs"
          :disabled="!meta.hasPrevPage || loading"
          @click="goToPage(meta.page - 1)"
        >
          {{ t('common.previous') }}
        </UiButton>
        <UiButton
          variant="outline"
          size="xs"
          :disabled="!meta.hasNextPage || loading"
          @click="goToPage(meta.page + 1)"
        >
          {{ t('common.next') }}
        </UiButton>
      </div>
    </div>

    <UiConfirmModal
      :open="Boolean(customerToDelete)"
      :title="t('customers.deleteTitle')"
      :message="
        t('customers.deleteConfirm', {
          name: customerToDelete?.name ?? '',
        })
      "
      :confirm-label="t('common.delete')"
      variant="error"
      :loading="deleting"
      @confirm="confirmDelete"
      @cancel="customerToDelete = null"
    />
  </div>
</template>
