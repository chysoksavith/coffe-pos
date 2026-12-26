<script setup lang="ts">
import type { ApiResponse } from '~/types/auth';
import { formatCentsKhr, formatCentsUsd } from '~/types/menu';
import type { DashboardSummary } from '~/types/order';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
});

const api = useApi();
const toast = useToast();
const { user, hasPermission } = useAuth();
const { activeBranch } = useActiveBranch();
const { t } = useI18n();

const canReadOrders = computed(
  () => user.value?.role?.name === 'super-admin' || hasPermission('order:read'),
);
const canReadReports = computed(
  () => user.value?.role?.name === 'super-admin' || hasPermission('report:read'),
);
const canReadShifts = computed(
  () => user.value?.role?.name === 'super-admin' || hasPermission('shift:read'),
);

const days = ref<7 | 14 | 30>(7);
const loading = ref(true);
const refreshing = ref(false);
const summary = ref<DashboardSummary | null>(null);

const dayOptions = [7, 14, 30] as const;

/** Formats an ISO timestamp into a concise local time string. */
function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Loads branch-scoped business KPIs, live sales, open shifts, and chart data. */
async function loadDashboard(isRefresh = false) {
  if (!canReadOrders.value) {
    loading.value = false;
    return;
  }

  if (isRefresh) {
    refreshing.value = true;
  } else {
    loading.value = true;
  }
  try {
    const res = await api<ApiResponse<DashboardSummary>>('/orders/dashboard', {
      query: {
        days: days.value,
        ...(activeBranch.value?.id ? { branchId: activeBranch.value.id } : {}),
      },
    });
    summary.value = res.data;
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    loading.value = false;
    refreshing.value = false;
  }
}

watch(
  () => activeBranch.value?.id,
  () => {
    void loadDashboard(); 
  },
);

onMounted(() => {
  void loadDashboard();
});
</script>

<template>
  <div class="w-full flex flex-col gap-4">
    <!-- Header + Date Range Switcher -->
    <div
      class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
    >
      <div>
        <h1 class="text-xl font-bold tracking-tight text-base-content">
          {{ t('admin.welcomeTitle', { name: user?.name ?? 'Admin' }) }}
        </h1>
        <p class="text-xs text-base-content/65 mt-0.5">
          {{ t('dashboard.subtitle') }}
        </p>
      </div>

      <div v-if="canReadOrders" class="flex items-center gap-2">
        <div class="join bg-base-100 border border-base-300/80 rounded-xl p-0.5">
          <button
            v-for="opt in dayOptions"
            :key="opt"
            type="button"
            class="btn btn-xs rounded-lg border-0"
            :class="
              days === opt
                ? 'btn-primary'
                : 'btn-ghost text-base-content/70'
            "
            @click="
              days = opt;
              void loadDashboard();
            "
          >
            {{ t('dashboard.lastDays', { days: opt }) }}
          </button>
        </div>

        <UiButton
          variant="ghost"
          size="sm"
          icon="fa-solid fa-arrows-rotate text-xs"
          :loading="refreshing"
          @click="loadDashboard(true)"
        >
          {{ t('dashboard.refresh') }}
        </UiButton>

        <UiButton
          to="/"
          variant="primary"
          size="sm"
          icon="fa-solid fa-cash-register text-xs"
        >
          {{ t('pos.terminalTitle') }}
        </UiButton>
      </div>
    </div>

    <!-- Business KPIs -->
    <div
      v-if="canReadOrders && summary"
      class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5"
    >
      <div
        class="rounded-2xl bg-base-100 border border-base-300/80 p-4 flex items-center gap-3.5 shadow-xs"
      >
        <div
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
        >
          <i class="fa-solid fa-sack-dollar text-sm" />
        </div>
        <div class="min-w-0">
          <p class="text-[11px] font-medium text-base-content/60">
            {{ t('dashboard.todayRevenue') }}
          </p>
          <p class="text-xl font-bold text-base-content tabular-nums leading-tight mt-0.5">
            {{ formatCentsUsd(summary.kpis.todayRevenueCents) }}
          </p>
          <p class="text-[11px] text-base-content/55">
            {{
              formatCentsKhr(
                summary.kpis.todayRevenueCents,
                activeBranch?.exchangeRateKhr ?? 4100,
              )
            }}
          </p>
        </div>
      </div>

      <div
        class="rounded-2xl bg-base-100 border border-base-300/80 p-4 flex items-center gap-3.5 shadow-xs"
      >
        <div
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-success/10 text-success"
        >
          <i class="fa-solid fa-receipt text-sm" />
        </div>
        <div class="min-w-0">
          <p class="text-[11px] font-medium text-base-content/60">
            {{ t('dashboard.todayOrders') }}
          </p>
          <p class="text-xl font-bold text-base-content tabular-nums leading-tight mt-0.5">
            {{ summary.kpis.todayOrdersCount }}
          </p>
          <p class="text-[11px] text-base-content/55">
            {{
              t('dashboard.avgTicket', {
                amount: formatCentsUsd(summary.kpis.todayAvgTicketCents),
              })
            }}
          </p>
        </div>
      </div>

      <div
        class="rounded-2xl bg-base-100 border border-base-300/80 p-4 flex items-center gap-3.5 shadow-xs"
      >
        <div
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning/10 text-warning"
        >
          <i class="fa-solid fa-vault text-sm" />
        </div>
        <div class="min-w-0">
          <p class="text-[11px] font-medium text-base-content/60">
            {{ t('dashboard.openShifts') }}
          </p>
          <p class="text-xl font-bold text-base-content tabular-nums leading-tight mt-0.5">
            {{ summary.kpis.openShiftsCount }}
          </p>
          <p class="text-[11px] text-base-content/55">
            {{
              t('dashboard.voidedOrders', {
                count: summary.kpis.periodVoidedCount,
              })
            }}
          </p>
        </div>
      </div>

      <div
        class="rounded-2xl bg-base-100 border border-base-300/80 p-4 flex items-center gap-3.5 shadow-xs"
      >
        <div
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-info/10 text-info"
        >
          <i class="fa-solid fa-address-book text-sm" />
        </div>
        <div class="min-w-0">
          <p class="text-[11px] font-medium text-base-content/60">
            {{ t('dashboard.registeredCustomers') }}
          </p>
          <p class="text-xl font-bold text-base-content tabular-nums leading-tight mt-0.5">
            {{ summary.kpis.activeCustomersCount }}
          </p>
          <p class="text-[11px] text-base-content/55 truncate">
            {{ activeBranch?.name ?? t('common.appName') }}
          </p>
        </div>
      </div>
    </div>

    <!-- Today's Live Sales & Active Open Shifts Widgets -->
    <div
      v-if="canReadOrders && summary"
      class="grid grid-cols-1 lg:grid-cols-2 gap-4"
    >
      <!-- Today's Live Sales Widget -->
      <div
        class="rounded-2xl bg-base-100 border border-base-300/80 p-4 shadow-xs flex flex-col gap-3"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <h2 class="text-sm font-bold text-base-content">
              {{ t('dashboard.liveSalesTitle') }}
            </h2>
            <span
              class="inline-flex items-center gap-1 rounded-full bg-success/15 text-success px-2 py-0.5 text-[10px] font-semibold"
            >
              <span class="h-1.5 w-1.5 rounded-full bg-success animate-pulse" />
              {{ t('dashboard.liveBadge') }}
            </span>
          </div>
          <UiButton
            v-if="canReadReports"
            to="/admin/reports"
            variant="ghost"
            size="xs"
            icon="fa-solid fa-chart-line text-[10px]"
          >
            {{ t('dashboard.viewReports') }}
          </UiButton>
        </div>

        <div class="grid grid-cols-3 gap-2.5">
          <div
            v-for="item in summary.todayPaymentBreakdown"
            :key="item.method"
            class="rounded-xl bg-base-200/60 border border-base-300/60 p-3"
          >
            <div class="flex items-center justify-between text-[11px] text-base-content/65">
              <span class="font-semibold">{{ item.method }}</span>
              <span class="tabular-nums">{{ item.count }}</span>
            </div>
            <p class="text-base font-bold text-base-content tabular-nums mt-1">
              {{ formatCentsUsd(item.amountCents) }}
            </p>
            <p class="text-[10px] text-base-content/55 tabular-nums">
              {{
                formatCentsKhr(
                  item.amountCents,
                  activeBranch?.exchangeRateKhr ?? 4100,
                )
              }}
            </p>
          </div>
        </div>
      </div>

      <!-- Active Open Shifts Widget -->
      <div
        class="rounded-2xl bg-base-100 border border-base-300/80 p-4 shadow-xs flex flex-col gap-3"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <h2 class="text-sm font-bold text-base-content">
              {{ t('dashboard.openShiftsTitle') }}
            </h2>
            <span class="badge badge-warning badge-xs font-bold">
              {{ summary.kpis.openShiftsCount }}
            </span>
          </div>
          <UiButton
            v-if="canReadShifts"
            to="/admin/shifts"
            variant="ghost"
            size="xs"
            icon="fa-solid fa-vault text-[10px]"
          >
            {{ t('dashboard.manageShifts') }}
          </UiButton>
        </div>

        <div
          v-if="summary.openShifts.length === 0"
          class="flex-1 flex items-center justify-center text-xs text-base-content/55 py-4"
        >
          {{ t('dashboard.noOpenShifts') }}
        </div>

        <div v-else class="space-y-2 max-h-44 overflow-y-auto">
          <div
            v-for="shift in summary.openShifts"
            :key="shift.id"
            class="flex items-center justify-between gap-3 rounded-xl bg-base-200/60 border border-base-300/60 px-3 py-2"
          >
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="text-xs font-semibold text-base-content truncate">
                  {{ shift.cashier.name }}
                </span>
                <span class="badge badge-ghost badge-xs font-mono">
                  {{ shift.branch.code }}
                </span>
              </div>
              <p class="text-[11px] text-base-content/60">
                {{ t('dashboard.openedAt') }} {{ formatTime(shift.openedAt) }} ·
                {{ t('dashboard.openingFloat') }} {{ formatCentsUsd(shift.openingCashCents) }}
              </p>
            </div>
            <div class="text-right shrink-0">
              <p class="text-xs font-bold text-base-content tabular-nums">
                {{ formatCentsUsd(shift.salesCents) }}
              </p>
              <p class="text-[11px] text-base-content/60 tabular-nums">
                {{ shift.ordersCount }} {{ t('reports.orders') }}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Loading Skeleton -->
    <div v-if="loading" class="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div class="lg:col-span-2 h-64 rounded-2xl bg-base-200/70 animate-pulse" />
      <div class="h-64 rounded-2xl bg-base-200/70 animate-pulse" />
    </div>

    <!-- Charts & Insights -->
    <AdminDashboardCharts
      v-else-if="canReadOrders && summary"
      :summary="summary"
      :days="days"
    />
  </div>
</template>
