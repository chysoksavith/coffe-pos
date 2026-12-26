<script setup lang="ts">
import type { ApiResponse, PaginationMeta } from '~/types/auth';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
  permission: 'error-log:read',
});

interface ErrorLogItem {
  id: string;
  source: 'API' | 'WEB';
  level: string;
  statusCode: number | null;
  method: string | null;
  path: string | null;
  message: string;
  stack: string | null;
  context: Record<string, unknown> | null;
  userId: string | null;
  telegramSent: boolean;
  createdAt: string;
}

interface ErrorLogStats {
  total: number;
  last24h: number;
  last7d: number;
  apiCount: number;
  webCount: number;
  telegramDelivered: number;
  telegramRate: number;
}

const api = useApi();
const toast = useToast();
const { hasPermission } = useAuth();
const { t } = useI18n();

const canManage = computed(() => hasPermission('error-log:manage'));

const loading = ref(true);
const busy = ref(false);
const logs = ref<ErrorLogItem[]>([]);
const stats = ref<ErrorLogStats | null>(null);
const page = ref(1);
const totalPages = ref(1);
const total = ref(0);
const sourceFilter = ref<'' | 'API' | 'WEB'>('');
const search = ref('');
const detailLog = ref<ErrorLogItem | null>(null);
const clearConfirmOpen = ref(false);
let searchTimer: ReturnType<typeof setTimeout> | null = null;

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

/** Loads aggregated error log statistics. */
async function loadStats() {
  try {
    const res = await api<ApiResponse<ErrorLogStats>>('/error-logs/stats');
    stats.value = res.data;
  } catch {
    // Non-blocking stats fetch
  }
}

/** Loads paginated error logs matching current source and search filters. */
async function loadLogs(targetPage = page.value) {
  loading.value = true;
  try {
    const res = await api<{
      data: ErrorLogItem[];
      meta: PaginationMeta;
    }>('/error-logs', {
      query: {
        page: targetPage,
        limit: 20,
        ...(sourceFilter.value ? { source: sourceFilter.value } : {}),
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

/** Refreshes both error stats and the log table. */
async function refreshAll() {
  await Promise.all([loadStats(), loadLogs(page.value)]);
}

/** Switches the source filter tab and reloads from page 1. */
function setSourceFilter(value: '' | 'API' | 'WEB') {
  if (sourceFilter.value === value) return;
  sourceFilter.value = value;
  void loadLogs(1);
}

/** Sends a sample error report to verify DB logging and Telegram delivery. */
async function handleTestAlert() {
  busy.value = true;
  try {
    await api('/error-logs/report', {
      method: 'POST',
      body: {
        source: 'WEB',
        level: 'WARN',
        path: '/admin/error-logs',
        message: 'Test alert triggered from Coffe POS Admin',
      },
    });
    toast.success(t('logs.testAlertSuccess'));
    await refreshAll();
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    busy.value = false;
  }
}

/** Cleans up old error logs beyond configured retention days. */
async function handleCleanup() {
  busy.value = true;
  try {
    const res = await api<ApiResponse<{ deletedCount: number }>>(
      '/error-logs/cleanup',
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

/** Clears all recorded error logs after confirmation. */
async function handleClearAll() {
  busy.value = true;
  try {
    const res = await api<ApiResponse<{ deletedCount: number }>>('/error-logs', {
      method: 'DELETE',
    });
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
          {{ t('admin.errorLogs') }}
        </h1>
        <p class="text-sm text-base-content/60 mt-0.5">
          {{ t('logs.errorLogsSubtitle') }}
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
          icon="fa-brands fa-telegram text-xs text-info"
          :loading="busy"
          @click="handleTestAlert"
        >
          {{ t('logs.sendTestAlert') }}
        </UiButton>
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
        <div class="stat-figure text-error">
          <i class="fa-solid fa-bug text-xl" />
        </div>
        <div class="stat-title">{{ t('logs.totalLogs') }}</div>
        <div class="stat-value text-2xl tabular-nums">{{ stats.total }}</div>
        <div class="stat-desc">
          {{ t('logs.last7dCount', { count: stats.last7d }) }}
        </div>
      </div>

      <div class="stat">
        <div class="stat-figure text-warning">
          <i class="fa-solid fa-clock text-xl" />
        </div>
        <div class="stat-title">{{ t('logs.last24h') }}</div>
        <div class="stat-value text-2xl tabular-nums">{{ stats.last24h }}</div>
        <div class="stat-desc">{{ t('admin.errorLogs') }}</div>
      </div>

      <div class="stat">
        <div class="stat-figure text-primary">
          <i class="fa-solid fa-server text-xl" />
        </div>
        <div class="stat-title">{{ t('logs.apiVsWeb') }}</div>
        <div class="stat-value text-2xl tabular-nums">
          {{ stats.apiCount }} / {{ stats.webCount }}
        </div>
        <div class="stat-desc">API / Web</div>
      </div>

      <div class="stat">
        <div class="stat-figure text-info">
          <i class="fa-brands fa-telegram text-xl" />
        </div>
        <div class="stat-title">{{ t('logs.telegramDelivered') }}</div>
        <div class="stat-value text-2xl tabular-nums">
          {{ stats.telegramDelivered }}
        </div>
        <div class="stat-desc">
          {{ t('logs.telegramRate', { rate: stats.telegramRate }) }}
        </div>
      </div>
    </section>

    <!-- Filter Bar -->
    <section class="card w-full bg-base-100 border border-base-300/70 rounded-box">
      <div class="card-body p-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div role="tablist" class="tabs tabs-box tabs-sm self-start">
            <button
              type="button"
              role="tab"
              class="tab"
              :class="{ 'tab-active': sourceFilter === '' }"
              @click="setSourceFilter('')"
            >
              {{ t('logs.allSources') }}
            </button>
            <button
              type="button"
              role="tab"
              class="tab"
              :class="{ 'tab-active': sourceFilter === 'API' }"
              @click="setSourceFilter('API')"
            >
              API
            </button>
            <button
              type="button"
              role="tab"
              class="tab"
              :class="{ 'tab-active': sourceFilter === 'WEB' }"
              @click="setSourceFilter('WEB')"
            >
              WEB
            </button>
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

    <!-- Error Logs Table -->
    <section class="card w-full bg-base-100 border border-base-300/70 rounded-box overflow-hidden">
      <div class="overflow-x-auto w-full">
        <table class="table table-sm w-full">
          <thead>
            <tr class="bg-base-200/60 text-base-content/70">
              <th>{{ t('logs.colSource') }}</th>
              <th>{{ t('logs.colMessage') }}</th>
              <th>{{ t('logs.colTelegram') }}</th>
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
                <div class="flex items-center gap-1.5">
                  <UiBadge
                    :variant="item.source === 'API' ? 'primary' : 'info'"
                    size="xs"
                  >
                    {{ item.source }}
                  </UiBadge>
                  <UiBadge
                    :variant="item.level === 'WARN' ? 'warning' : 'error'"
                    size="xs"
                  >
                    {{ item.statusCode ?? item.level }}
                  </UiBadge>
                </div>
              </td>
              <td class="max-w-md">
                <p class="font-medium text-base-content truncate">
                  {{ item.message }}
                </p>
                <p v-if="item.path" class="text-[11px] font-mono text-base-content/55 truncate">
                  {{ [item.method, item.path].filter(Boolean).join(' ') }}
                </p>
              </td>
              <td>
                <UiBadge
                  :variant="item.telegramSent ? 'success' : 'ghost'"
                  size="xs"
                >
                  {{ item.telegramSent ? t('logs.sent') : t('logs.notSent') }}
                </UiBadge>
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
        class="modal-box rounded-2xl max-w-2xl border border-base-300/80 shadow-xl space-y-4"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-center gap-2">
            <UiBadge :variant="detailLog.source === 'API' ? 'primary' : 'info'">
              {{ detailLog.source }}
            </UiBadge>
            <UiBadge :variant="detailLog.level === 'WARN' ? 'warning' : 'error'">
              {{ detailLog.statusCode ?? detailLog.level }}
            </UiBadge>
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

        <div class="space-y-3 text-sm">
          <p class="font-semibold text-base-content">{{ detailLog.message }}</p>
          <p v-if="detailLog.path" class="text-xs font-mono text-base-content/70">
            {{ [detailLog.method, detailLog.path].filter(Boolean).join(' ') }}
          </p>

          <div v-if="detailLog.stack" class="space-y-1">
            <p class="text-xs font-semibold text-base-content/70">
              {{ t('logs.stackTrace') }}
            </p>
            <pre class="max-h-56 overflow-auto rounded-xl bg-base-200 p-3 text-xs font-mono whitespace-pre-wrap">{{ detailLog.stack }}</pre>
          </div>

          <div v-if="detailLog.context" class="space-y-1">
            <p class="text-xs font-semibold text-base-content/70">
              {{ t('logs.contextData') }}
            </p>
            <pre class="max-h-40 overflow-auto rounded-xl bg-base-200 p-3 text-xs font-mono">{{ JSON.stringify(detailLog.context, null, 2) }}</pre>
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
