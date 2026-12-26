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

const days = ref<7 | 14 | 30>(7);
const loading = ref(true);
const summary = ref<DashboardSummary | null>(null);

const dayOptions = [7, 14, 30] as const;

/** Loads branch-scoped business KPIs and chart data. */
async function loadDashboard() {
  if (!canReadOrders.value) {
    loading.value = false;
    return;
  }

  loading.value = true;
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
