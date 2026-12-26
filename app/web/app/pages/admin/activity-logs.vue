<script setup lang="ts">
import type { ApiResponse, PaginationMeta } from '~/types/auth';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
  permission: 'activity-log:read',
});

interface ActivityLogItem {
  id: string;
  userId: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  summary: string;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
  } | null;
}

interface ActivityLogStats {
  total: number;
  last24h: number;
  last7d: number;
  uniqueUsers24h: number;
  topAction: string | null;
}

const api = useApi();
const toast = useToast();
const { hasPermission } = useAuth();
const { t } = useI18n();

const canManage = computed(() => hasPermission('activity-log:manage'));

const loading = ref(true);
const busy = ref(false);
const logs = ref<ActivityLogItem[]>([]);
const stats = ref<ActivityLogStats | null>(null);
const page = ref(1);
const totalPages = ref(1);
const total = ref(0);
const actionFilter = ref('');
const search = ref('');
const detailLog = ref<ActivityLogItem | null>(null);
const clearConfirmOpen = ref(false);
let searchTimer: ReturnType<typeof setTimeout> | null = null;

const actionOptions = computed(() => [
  { label: t('logs.allActions'), value: '' },
  { label: 'AUTH_LOGIN', value: 'AUTH_LOGIN' },
  { label: 'AUTH_LOGOUT', value: 'AUTH_LOGOUT' },
  { label: 'AUTH_REGISTER', value: 'AUTH_REGISTER' },
  { label: 'AUTH_PASSWORD_CHANGED', value: 'AUTH_PASSWORD_CHANGED' },
  { label: 'AUTH_IMPERSONATE', value: 'AUTH_IMPERSONATE' },
  { label: 'USER_CREATED', value: 'USER_CREATED' },
  { label: 'USER_UPDATED', value: 'USER_UPDATED' },
  { label: 'USER_ROLE_CHANGED', value: 'USER_ROLE_CHANGED' },
  { label: 'USER_STATUS_TOGGLED', value: 'USER_STATUS_TOGGLED' },
  { label: 'USER_PASSWORD_RESET', value: 'USER_PASSWORD_RESET' },
  { label: 'USER_BRANCHES_UPDATED', value: 'USER_BRANCHES_UPDATED' },
  { label: 'USER_DELETED', value: 'USER_DELETED' },
  { label: 'ROLE_CREATED', value: 'ROLE_CREATED' },
  { label: 'ROLE_UPDATED', value: 'ROLE_UPDATED' },
  { label: 'ROLE_DELETED', value: 'ROLE_DELETED' },
  { label: 'SHIFT_OPENED', value: 'SHIFT_OPENED' },
  { label: 'SHIFT_CASH_MOVEMENT', value: 'SHIFT_CASH_MOVEMENT' },
  { label: 'SHIFT_CLOSED', value: 'SHIFT_CLOSED' },
  { label: 'BRANCH_CREATED', value: 'BRANCH_CREATED' },
  { label: 'BRANCH_UPDATED', value: 'BRANCH_UPDATED' },
  { label: 'BRANCH_DELETED', value: 'BRANCH_DELETED' },
  { label: 'BRANCH_PRODUCT_UPDATED', value: 'BRANCH_PRODUCT_UPDATED' },
  { label: 'PRODUCT_CREATED', value: 'PRODUCT_CREATED' },
  { label: 'PRODUCT_UPDATED', value: 'PRODUCT_UPDATED' },
  { label: 'PRODUCT_DELETED', value: 'PRODUCT_DELETED' },
  { label: 'CATEGORY_CREATED', value: 'CATEGORY_CREATED' },
  { label: 'CATEGORY_UPDATED', value: 'CATEGORY_UPDATED' },
  { label: 'CATEGORY_DELETED', value: 'CATEGORY_DELETED' },
  { label: 'MODIFIER_CREATED', value: 'MODIFIER_CREATED' },
  { label: 'MODIFIER_UPDATED', value: 'MODIFIER_UPDATED' },
  { label: 'MODIFIER_DELETED', value: 'MODIFIER_DELETED' },
  { label: 'ERROR_LOGS_CLEANUP', value: 'ERROR_LOGS_CLEANUP' },
  { label: 'ERROR_LOGS_CLEARED', value: 'ERROR_LOGS_CLEARED' },
]);

watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    void loadLogs(1);
  }, 300);
});

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer);
});

/** Formats an ISO timestamp into a concise local date/time string. */
function formatDateTime(value: string): string {
  return new Date(value).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/** Loads aggregated activity log statistics. */
async function loadStats() {
  try {
    const res = await api<ApiResponse<ActivityLogStats>>('/activity-logs/stats');
    stats.value = res.data;
  } catch {
    // Non-blocking stats fetch
  }
}

/** Loads paginated activity logs matching current filters. */
async function loadLogs(targetPage = page.value) {
  loading.value = true;
  try {
    const res = await api<{
      data: ActivityLogItem[];
      meta: PaginationMeta;
    }>('/activity-logs', {
      query: {
        page: targetPage,
        limit: 20,
        ...(actionFilter.value ? { action: actionFilter.value } : {}),
        ...(search.value.trim() ? { search: search.value.trim() } : {}),
      },
    });
    logs.value = res.data;
    page.value = res.meta.page;
    totalPages.value = res.meta.totalPages;
    total.value = res.meta.total;
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    loading.value = false;
  }
}

/** Refreshes both stats and the activity log table. */
async function refreshAll() {
  await Promise.all([loadStats(), loadLogs(page.value)]);
}

/** Cleans up old activity logs beyond configured retention days. */
async function handleCleanup() {
  busy.value = true;
  try {
    const res = await api<ApiResponse<{ deletedCount: number }>>(
      '/activity-logs/cleanup',
      { method: 'POST' },
    );
    toast.success(t('logs.cleanupSuccess', { count: res.data.deletedCount }));
    await refreshAll();
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    busy.value = false;
  }
}

/** Clears all recorded activity logs after confirmation. */
async function handleClearAll() {
  busy.value = true;
  try {
    const res = await api<ApiResponse<{ deletedCount: number }>>(
      '/activity-logs',
      { method: 'DELETE' },
    );
    clearConfirmOpen.value = false;
    toast.success(t('logs.clearAllSuccess', { count: res.data.deletedCount }));
    await refreshAll();
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    busy.value = false;
  }
}

onMounted(() => {
  void refreshAll();
});
</script>

<template>
  <div class="w-full space-y-5">
    <!-- Header -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-base-content">
          {{ t('admin.activityLogs') }}
        </h1>
        <p class="text-sm text-base-content/60 mt-0.5">
          {{ t('logs.activityLogsSubtitle') }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UiButton
          variant="ghost"
          outline
          size="sm"
          class="rounded-xl"
          icon="fa-solid fa-arrows-rotate text-xs"
          :loading="loading"
          @click="refreshAll"
        />
        <UiButton
          v-if="canManage"
          variant="ghost"
          outline
          size="sm"
          class="rounded-xl"
          icon="fa-solid fa-broom text-xs"
          :loading="busy"
          @click="handleCleanup"
        >
          {{ t('logs.cleanupOld') }}
        </UiButton>
        <UiButton
          v-if="canManage"
          variant="error"
          outline
          size="sm"
          class="rounded-xl"
          icon="fa-solid fa-trash text-xs"
          :disabled="busy || (stats?.total ?? 0) === 0"
          @click="clearConfirmOpen = true"
        >
          {{ t('logs.clearAll') }}
        </UiButton>
      </div>
    </div>

    <!-- Stats -->
    <section
      v-if="stats"
      class="stats stats-vertical lg:stats-horizontal w-full bg-base-100 border border-base-300/70 rounded-box shadow-xs"
    >
      <div class="stat">
        <div class="stat-figure text-primary">
          <i class="fa-solid fa-clock-rotate-left text-xl" />
        </div>
        <div class="stat-title">{{ t('logs.totalLogs') }}</div>
        <div class="stat-value text-2xl tabular-nums">{{ stats.total }}</div>
        <div class="stat-desc">
          {{ t('logs.last7dCount', { count: stats.last7d }) }}
        </div>
      </div>

      <div class="stat">
        <div class="stat-figure text-success">
          <i class="fa-solid fa-bolt text-xl" />
        </div>
        <div class="stat-title">{{ t('logs.last24h') }}</div>
        <div class="stat-value text-2xl tabular-nums">{{ stats.last24h }}</div>
        <div class="stat-desc">{{ t('admin.activityLogs') }}</div>
      </div>

      <div class="stat">
        <div class="stat-figure text-info">
          <i class="fa-solid fa-users text-xl" />
        </div>
        <div class="stat-title">{{ t('logs.uniqueUsers24h') }}</div>
        <div class="stat-value text-2xl tabular-nums">
          {{ stats.uniqueUsers24h }}
        </div>
        <div class="stat-desc">{{ t('logs.last24h') }}</div>
      </div>

      <div class="stat">
        <div class="stat-figure text-warning">
          <i class="fa-solid fa-fire text-xl" />
        </div>
        <div class="stat-title">{{ t('logs.topAction') }}</div>
        <div class="stat-value text-base font-mono truncate">
          {{ stats.topAction ?? '—' }}
        </div>
        <div class="stat-desc">7d</div>
      </div>
    </section>

    <!-- Filter Bar -->
    <section class="card w-full bg-base-100 border border-base-300/70 rounded-box">
      <div class="card-body p-4">
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div class="w-full sm:w-56">
            <FormSelect
              v-model="actionFilter"
              :options="actionOptions"
              size="sm"
              @update:model-value="loadLogs(1)"
            />
          </div>
          <div class="w-full sm:w-72">
            <FormInput
              v-model="search"
              size="sm"
              :placeholder="t('logs.searchLogsPlaceholder')"
            />
          </div>
        </div>
      </div>
    </section>

    <!-- Activity Logs Table -->
    <section class="card w-full bg-base-100 border border-base-300/70 rounded-box overflow-hidden">
      <div class="overflow-x-auto w-full">
        <table class="table table-sm w-full">
          <thead>
            <tr class="bg-base-200/60 text-base-content/70">
              <th>{{ t('logs.colAction') }}</th>
              <th>{{ t('logs.colUser') }}</th>
              <th>{{ t('logs.colSummary') }}</th>
              <th>{{ t('logs.colTime') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="loading">
              <td colspan="4" class="py-10 text-center text-base-content/60">
                <span class="loading loading-spinner loading-sm mr-2" />
                {{ t('common.loading') }}
              </td>
            </tr>
            <tr v-else-if="logs.length === 0">
              <td colspan="4" class="py-10 text-center text-base-content/60">
                {{ t('common.noData') }}
              </td>
            </tr>
            <tr
              v-for="item in logs"
              v-else
              :key="item.id"
              class="hover:bg-base-200/50 cursor-pointer transition-colors"
              @click="detailLog = item"
            >
              <td>
                <UiBadge variant="primary" size="xs" class="font-mono">
                  {{ item.action }}
                </UiBadge>
              </td>
              <td>
                <template v-if="item.user">
                  <p class="font-medium text-base-content">{{ item.user.name }}</p>
                  <p class="text-[11px] text-base-content/55">{{ item.user.email }}</p>
                </template>
                <span v-else class="text-xs text-base-content/50">
                  {{ t('logs.system') }}
                </span>
              </td>
              <td class="max-w-md">
                <p class="text-sm text-base-content truncate">{{ item.summary }}</p>
                <p v-if="item.targetType" class="text-[11px] font-mono text-base-content/55">
                  {{ item.targetType }}{{ item.targetId ? `: ${item.targetId}` : '' }}
                </p>
              </td>
              <td class="text-xs text-base-content/70 whitespace-nowrap">
                {{ formatDateTime(item.createdAt) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div
        v-if="totalPages > 1"
        class="flex items-center justify-between px-4 py-3 border-t border-base-200 text-xs text-base-content/70"
      >
        <span>{{ t('shifts.pageOf', { page, totalPages }) }} ({{ total }})</span>
        <div class="join">
          <button
            type="button"
            class="join-item btn btn-xs btn-ghost"
            :disabled="page <= 1 || loading"
            @click="loadLogs(page - 1)"
          >
            {{ t('shifts.previous') }}
          </button>
          <button
            type="button"
            class="join-item btn btn-xs btn-ghost"
            :disabled="page >= totalPages || loading"
            @click="loadLogs(page + 1)"
          >
            {{ t('shifts.next') }}
          </button>
        </div>
      </div>
    </section>

    <!-- Details Modal -->
    <dialog class="modal" :class="{ 'modal-open': Boolean(detailLog) }">
      <div
        v-if="detailLog"
        class="modal-box rounded-2xl max-w-xl border border-base-300/80 shadow-xl space-y-4"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-center gap-2">
            <UiBadge variant="primary" class="font-mono">{{ detailLog.action }}</UiBadge>
            <span class="text-xs text-base-content/60">
              {{ formatDateTime(detailLog.createdAt) }}
            </span>
          </div>
          <button
            type="button"
            class="btn btn-ghost btn-xs btn-square"
            @click="detailLog = null"
          >
            <i class="fa-solid fa-xmark" />
          </button>
        </div>

        <div class="space-y-2 text-sm">
          <p class="font-medium text-base-content">{{ detailLog.summary }}</p>
          <p v-if="detailLog.user" class="text-xs text-base-content/70">
            {{ detailLog.user.name }} ({{ detailLog.user.email }})
          </p>
          <p v-if="detailLog.targetType || detailLog.targetId" class="text-xs text-base-content/70">
            {{ detailLog.targetType }}: <code>{{ detailLog.targetId }}</code>
          </p>
          <div v-if="detailLog.metadata" class="space-y-1 pt-1">
            <p class="text-xs font-semibold text-base-content/70">
              {{ t('logs.contextData') }}
            </p>
            <pre class="max-h-48 overflow-auto rounded-xl bg-base-200 p-3 text-xs font-mono">{{ JSON.stringify(detailLog.metadata, null, 2) }}</pre>
          </div>
        </div>

        <div class="modal-action">
          <UiButton variant="ghost" size="sm" class="rounded-xl" @click="detailLog = null">
            {{ t('common.close') }}
          </UiButton>
        </div>
      </div>
      <form method="dialog" class="modal-backdrop">
        <button type="button" @click="detailLog = null">{{ t('common.close') }}</button>
      </form>
    </dialog>

    <UiConfirmModal
      :open="clearConfirmOpen"
      :title="t('logs.clearAllConfirmTitle')"
      :message="t('logs.clearAllConfirmMessage')"
      variant="error"
      :loading="busy"
      @close="clearConfirmOpen = false"
      @confirm="handleClearAll"
    />
  </div>
</template>
