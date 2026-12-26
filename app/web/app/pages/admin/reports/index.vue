<script setup lang="ts">
import type { SelectOption } from '~/components/form/Select.vue';
import type { ApiResponse } from '~/types/auth';
import { formatCentsKhr, formatCentsUsd } from '~/types/menu';
import type {
  BranchComparisonReport,
  SalesSummaryReport,
  TopProductsReport,
} from '~/types/report';
import { exportSalesReportPdf } from '~/utils/export-report-pdf';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
});

const api = useApi();
const config = useRuntimeConfig();
const toast = useToast();
const { user, token, hasPermission } = useAuth();
const { branches, activeBranch } = useActiveBranch();
const { t, locale } = useI18n();

const canManageAllBranches = computed(
  () =>
    user.value?.role?.name === 'super-admin' ||
    hasPermission('branch:manage_all'),
);

/** Formats a local Date object as YYYY-MM-DD. */
function toDateInput(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const today = new Date();
const defaultStart = new Date(today);
defaultStart.setDate(today.getDate() - 6);

const startDate = ref(toDateInput(defaultStart));
const endDate = ref(toDateInput(today));
const selectedBranchId = ref<string>(
  canManageAllBranches.value ? '' : (activeBranch.value?.id ?? ''),
);
const activePreset = ref<'today' | '7d' | '30d' | 'month' | 'custom'>('7d');

const loading = ref(true);
const exporting = ref(false);
const summary = ref<SalesSummaryReport | null>(null);
const topProducts = ref<TopProductsReport | null>(null);
const branchComparison = ref<BranchComparisonReport | null>(null);

const effectiveExchangeRate = computed(() => {
  const target = branches.value.find((b) => b.id === selectedBranchId.value);
  return target?.exchangeRateKhr ?? activeBranch.value?.exchangeRateKhr ?? 4100;
});

const branchOptions = computed<SelectOption[]>(() => {
  const opts: SelectOption[] = [];
  if (canManageAllBranches.value) {
    opts.push({ label: t('reports.allBranches'), value: '' });
  }
  for (const b of branches.value) {
    opts.push({ label: `${b.code} — ${b.name}`, value: b.id });
  }
  return opts;
});

const selectedBranchLabel = computed(() => {
  if (!selectedBranchId.value) {
    return t('reports.allBranches');
  }
  const found = branches.value.find((b) => b.id === selectedBranchId.value);
  return found ? `${found.code} — ${found.name}` : t('reports.allBranches');
});

/** Applies a quick date range preset and reloads reports. */
function applyPreset(preset: 'today' | '7d' | '30d' | 'month') {
  const now = new Date();
  const end = toDateInput(now);
  let start = end;

  if (preset === '7d') {
    const d = new Date(now);
    d.setDate(now.getDate() - 6);
    start = toDateInput(d);
  } else if (preset === '30d') {
    const d = new Date(now);
    d.setDate(now.getDate() - 29);
    start = toDateInput(d);
  } else if (preset === 'month') {
    start = toDateInput(new Date(now.getFullYear(), now.getMonth(), 1));
  }

  activePreset.value = preset;
  startDate.value = start;
  endDate.value = end;
  void loadReports();
}

/** Handles manual date input changes. */
function handleCustomDateChange() {
  activePreset.value = 'custom';
  void loadReports();
}

/** Fetches summary, top products, and (for global admins) branch comparison in parallel. */
async function loadReports() {
  loading.value = true;
  try {
    const baseQuery: Record<string, string> = {
      startDate: startDate.value,
      endDate: endDate.value,
    };
    if (selectedBranchId.value) {
      baseQuery.branchId = selectedBranchId.value;
    }

    const requests: [
      Promise<ApiResponse<SalesSummaryReport>>,
      Promise<ApiResponse<TopProductsReport>>,
      Promise<ApiResponse<BranchComparisonReport> | null>,
    ] = [
      api<ApiResponse<SalesSummaryReport>>('/reports/summary', {
        query: baseQuery,
      }),
      api<ApiResponse<TopProductsReport>>('/reports/top-products', {
        query: { ...baseQuery, limit: 10 },
      }),
      canManageAllBranches.value
        ? api<ApiResponse<BranchComparisonReport>>('/reports/branches', {
            query: {
              startDate: startDate.value,
              endDate: endDate.value,
            },
          })
        : Promise.resolve(null),
    ];

    const [summaryRes, topRes, branchRes] = await Promise.all(requests);
    summary.value = summaryRes.data;
    topProducts.value = topRes.data;
    branchComparison.value = branchRes?.data ?? null;
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    loading.value = false;
  }
}

/** Downloads the filtered sales report as a CSV file for accounting. */
async function handleExportCsv() {
  exporting.value = true;
  try {
    const params = new URLSearchParams({
      startDate: startDate.value,
      endDate: endDate.value,
    });
    if (selectedBranchId.value) {
      params.set('branchId', selectedBranchId.value);
    }

    const response = await fetch(
      `${config.public.apiBase}/reports/export?${params.toString()}`,
      {
        headers: token.value
          ? { Authorization: `Bearer ${token.value}` }
          : undefined,
      },
    );

    if (!response.ok) {
      throw new Error(t('reports.exportFailed'));
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sales-report-${startDate.value}_to_${endDate.value}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success(t('reports.exportSuccess'));
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('reports.exportFailed')));
  } finally {
    exporting.value = false;
  }
}

/** Opens the print-to-PDF dialog with a clean A4 sales report layout. */
function handleExportPdf() {
  if (!summary.value) return;
  exportSalesReportPdf({
    brandName: t('brand.name'),
    title: t('reports.title'),
    branchLabel: selectedBranchLabel.value,
    exchangeRateKhr: effectiveExchangeRate.value,
    locale: locale.value,
    summary: summary.value,
    topProducts: topProducts.value,
    branchComparison: canManageAllBranches.value ? branchComparison.value : null,
    labels: {
      reportPeriod: t('reports.reportPeriod'),
      branch: t('reports.branch'),
      generatedAt: t('reports.generatedAt'),
      netRevenue: t('reports.netRevenue'),
      completedOrders: t('reports.completedOrders'),
      averageTicket: t('reports.averageTicket'),
      discountsAndVoids: t('reports.discountsAndVoids'),
      paymentMixTitle: t('reports.paymentMixTitle'),
      method: t('reports.method'),
      transactions: t('reports.transactions'),
      revenue: t('reports.revenue'),
      share: t('reports.share'),
      branchComparisonTitle: t('reports.branchComparisonTitle'),
      orders: t('reports.orders'),
      avgTicket: t('reports.avgTicket'),
      voids: t('reports.voids'),
      topProductsTitle: t('reports.topProductsTitle'),
      topCategoriesTitle: t('reports.topCategoriesTitle'),
      product: t('reports.product'),
      category: t('reports.category'),
      qtySold: t('reports.qtySold'),
      noData: t('reports.noDataInRange'),
    },
  });
}

/** Returns localized product or category display label. */
function localizedName(en: string, km: string | null): string {
  return locale.value === 'km' && km ? km : en;
}

watch(selectedBranchId, () => {
  void loadReports();
});

watch(
  () => activeBranch.value?.id,
  (nextId) => {
    if (!canManageAllBranches.value && nextId && !selectedBranchId.value) {
      selectedBranchId.value = nextId;
      void loadReports();
    }
  },
);

onMounted(() => {
  if (!canManageAllBranches.value && !selectedBranchId.value && activeBranch.value?.id) {
    selectedBranchId.value = activeBranch.value.id;
  }
  void loadReports();
});
</script>

<template>
  <div class="w-full flex flex-col gap-4">
    <!-- Page Header & Export -->
    <div
      class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
    >
      <div>
        <h1 class="text-xl font-bold tracking-tight text-base-content">
          {{ t('reports.title') }}
        </h1>
        <p class="text-xs text-base-content/65 mt-0.5">
          {{ t('reports.subtitle') }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UiButton
          variant="ghost"
          outline
          size="sm"
          icon="fa-solid fa-file-pdf text-xs"
          :disabled="loading || !summary"
          @click="handleExportPdf"
        >
          {{ t('reports.exportPdf') }}
        </UiButton>

        <UiButton
          variant="primary"
          size="sm"
          icon="fa-solid fa-file-csv text-xs"
          :loading="exporting"
          @click="handleExportCsv"
        >
          {{ t('reports.exportCsv') }}
        </UiButton>
      </div>
    </div>

    <!-- Filters Bar -->
    <div
      class="w-full rounded-2xl bg-base-100 border border-base-300/80 p-4 shadow-xs flex flex-col gap-3"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="join bg-base-200/70 rounded-xl p-0.5">
          <button
            v-for="preset in [
              { key: 'today', label: t('reports.presetToday') },
              { key: '7d', label: t('reports.preset7d') },
              { key: '30d', label: t('reports.preset30d') },
              { key: 'month', label: t('reports.presetThisMonth') },
            ] as const"
            :key="preset.key"
            type="button"
            class="btn btn-xs rounded-lg border-0"
            :class="
              activePreset === preset.key
                ? 'btn-primary'
                : 'btn-ghost text-base-content/75'
            "
            @click="applyPreset(preset.key)"
          >
            {{ preset.label }}
          </button>
        </div>

        <span
          v-if="summary"
          class="text-[11px] text-base-content/55 font-mono"
        >
          {{ summary.range.timezone }}
        </span>
      </div>

      <div
        class="grid grid-cols-1 sm:grid-cols-2 gap-3"
        :class="
          canManageAllBranches || branches.length > 1
            ? 'lg:grid-cols-3'
            : 'lg:grid-cols-2'
        "
      >
        <FormInput
          v-model="startDate"
          type="date"
          size="sm"
          :label="t('reports.startDate')"
          @change="handleCustomDateChange"
        />

        <FormInput
          v-model="endDate"
          type="date"
          size="sm"
          :label="t('reports.endDate')"
          @change="handleCustomDateChange"
        />

        <FormSelect
          v-if="canManageAllBranches || branches.length > 1"
          v-model="selectedBranchId"
          size="sm"
          :label="t('reports.branchFilter')"
          :options="branchOptions"
          :searchable="branchOptions.length > 5"
        />
      </div>
    </div>

    <!-- Loading Skeleton -->
    <div v-if="loading" class="space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div
          v-for="n in 4"
          :key="n"
          class="h-24 rounded-2xl bg-base-200/70 animate-pulse"
        />
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div class="lg:col-span-2 h-72 rounded-2xl bg-base-200/70 animate-pulse" />
        <div class="h-72 rounded-2xl bg-base-200/70 animate-pulse" />
      </div>
    </div>

    <template v-else-if="summary">
      <!-- KPI Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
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
              {{ t('reports.netRevenue') }}
            </p>
            <p class="text-xl font-bold text-base-content tabular-nums leading-tight mt-0.5">
              {{ formatCentsUsd(summary.kpis.revenueCents) }}
            </p>
            <p class="text-[11px] text-base-content/55 tabular-nums">
              {{ formatCentsKhr(summary.kpis.revenueCents, effectiveExchangeRate) }}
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
              {{ t('reports.completedOrders') }}
            </p>
            <p class="text-xl font-bold text-base-content tabular-nums leading-tight mt-0.5">
              {{ summary.kpis.orderCount }}
            </p>
            <p class="text-[11px] text-base-content/55 tabular-nums">
              {{
                t('reports.taxCollected', {
                  amount: formatCentsUsd(summary.kpis.taxCents),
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
            <i class="fa-solid fa-mug-hot text-sm" />
          </div>
          <div class="min-w-0">
            <p class="text-[11px] font-medium text-base-content/60">
              {{ t('reports.averageTicket') }}
            </p>
            <p class="text-xl font-bold text-base-content tabular-nums leading-tight mt-0.5">
              {{ formatCentsUsd(summary.kpis.averageTicketCents) }}
            </p>
            <p class="text-[11px] text-base-content/55 tabular-nums">
              {{
                formatCentsKhr(
                  summary.kpis.averageTicketCents,
                  effectiveExchangeRate,
                )
              }}
            </p>
          </div>
        </div>

        <div
          class="rounded-2xl bg-base-100 border border-base-300/80 p-4 flex items-center gap-3.5 shadow-xs"
        >
          <div
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-error/10 text-error"
          >
            <i class="fa-solid fa-ban text-sm" />
          </div>
          <div class="min-w-0">
            <p class="text-[11px] font-medium text-base-content/60">
              {{ t('reports.discountsAndVoids') }}
            </p>
            <p class="text-xl font-bold text-base-content tabular-nums leading-tight mt-0.5">
              {{
                formatCentsUsd(
                  summary.kpis.voidedCents + summary.kpis.refundedCents,
                )
              }}
            </p>
            <p class="text-[11px] text-base-content/55">
              {{
                t('reports.voidsAndRefunds', {
                  voids: summary.kpis.voidedCount,
                  refunds: summary.kpis.refundedCount,
                })
              }}
            </p>
          </div>
        </div>
      </div>

      <!-- Charts Row -->
      <AdminReportCharts :summary="summary" />

      <!-- Branch Comparison Table (Cross-Branch Owners/Super-Admin) -->
      <div
        v-if="canManageAllBranches && branchComparison"
        class="w-full rounded-2xl bg-base-100 border border-base-300/80 p-4 shadow-xs"
      >
        <div class="mb-3">
          <h2 class="text-sm font-bold text-base-content">
            {{ t('reports.branchComparisonTitle') }}
          </h2>
          <p class="text-xs text-base-content/60 mt-0.5">
            {{ t('reports.branchComparisonSubtitle') }}
          </p>
        </div>

        <div class="overflow-x-auto">
          <table class="table table-sm w-full">
            <thead>
              <tr class="text-[11px] uppercase text-base-content/60">
                <th>{{ t('reports.branch') }}</th>
                <th class="text-right">{{ t('reports.orders') }}</th>
                <th class="text-right">{{ t('reports.revenue') }}</th>
                <th class="text-right">{{ t('reports.avgTicket') }}</th>
                <th class="text-right">{{ t('reports.voids') }}</th>
                <th class="w-40">{{ t('reports.share') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in branchComparison.branches"
                :key="row.branchId"
                class="hover:bg-base-200/40"
              >
                <td>
                  <div class="flex items-center gap-2">
                    <span class="badge badge-ghost badge-xs font-mono">
                      {{ row.branchCode }}
                    </span>
                    <span class="font-medium text-base-content">
                      {{ row.branchName }}
                    </span>
                  </div>
                </td>
                <td class="text-right tabular-nums">{{ row.orderCount }}</td>
                <td class="text-right tabular-nums">
                  <div class="font-bold text-base-content">
                    {{ formatCentsUsd(row.revenueCents) }}
                  </div>
                  <div class="text-[10px] text-base-content/55">
                    {{ formatCentsKhr(row.revenueCents, row.exchangeRateKhr) }}
                  </div>
                </td>
                <td class="text-right tabular-nums">
                  {{ formatCentsUsd(row.averageTicketCents) }}
                </td>
                <td class="text-right tabular-nums text-base-content/70">
                  {{ row.voidedCount }} / {{ row.refundedCount }}
                </td>
                <td>
                  <div class="flex items-center gap-2">
                    <progress
                      class="progress progress-primary h-2 flex-1"
                      :value="row.revenueSharePct"
                      max="100"
                    />
                    <span class="text-xs font-semibold tabular-nums w-10 text-right">
                      {{ row.revenueSharePct }}%
                    </span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Top Products & Top Categories -->
      <div
        v-if="topProducts"
        class="grid grid-cols-1 lg:grid-cols-3 gap-4"
      >
        <!-- Top Products (2/3) -->
        <div
          class="lg:col-span-2 rounded-2xl bg-base-100 border border-base-300/80 p-4 shadow-xs"
        >
          <h2 class="text-sm font-bold text-base-content mb-3">
            {{ t('reports.topProductsTitle') }}
          </h2>

          <div
            v-if="topProducts.products.length === 0"
            class="py-8 text-center text-xs text-base-content/55"
          >
            {{ t('reports.noDataInRange') }}
          </div>

          <div v-else class="overflow-x-auto">
            <table class="table table-sm w-full">
              <thead>
                <tr class="text-[11px] uppercase text-base-content/60">
                  <th class="w-10">#</th>
                  <th>{{ t('reports.product') }}</th>
                  <th>{{ t('reports.category') }}</th>
                  <th class="text-right">{{ t('reports.qtySold') }}</th>
                  <th class="text-right">{{ t('reports.revenue') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(item, idx) in topProducts.products"
                  :key="item.productId"
                >
                  <td>
                    <span
                      class="flex h-5 w-5 items-center justify-center rounded-md bg-primary/10 text-primary text-[11px] font-bold"
                    >
                      {{ idx + 1 }}
                    </span>
                  </td>
                  <td>
                    <div class="font-medium text-base-content">
                      {{ localizedName(item.productNameEn, item.productNameKm) }}
                    </div>
                    <div class="text-[10px] font-mono text-base-content/55">
                      {{ item.sku }}
                    </div>
                  </td>
                  <td class="text-xs text-base-content/75">
                    {{ localizedName(item.categoryNameEn, item.categoryNameKm) }}
                  </td>
                  <td class="text-right font-semibold tabular-nums">
                    {{ item.quantity }}
                  </td>
                  <td class="text-right font-bold tabular-nums">
                    {{ formatCentsUsd(item.revenueCents) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Top Categories (1/3) -->
        <div
          class="rounded-2xl bg-base-100 border border-base-300/80 p-4 shadow-xs"
        >
          <h2 class="text-sm font-bold text-base-content mb-3">
            {{ t('reports.topCategoriesTitle') }}
          </h2>

          <div
            v-if="topProducts.categories.length === 0"
            class="py-8 text-center text-xs text-base-content/55"
          >
            {{ t('reports.noDataInRange') }}
          </div>

          <div v-else class="space-y-2.5">
            <div
              v-for="(cat, idx) in topProducts.categories"
              :key="cat.categoryId"
              class="flex items-center justify-between gap-2 rounded-xl bg-base-200/50 border border-base-300/60 px-3 py-2"
            >
              <div class="flex items-center gap-2 min-w-0">
                <span
                  class="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary text-[11px] font-bold"
                >
                  {{ idx + 1 }}
                </span>
                <div class="min-w-0">
                  <p class="text-xs font-semibold text-base-content truncate">
                    {{ localizedName(cat.nameEn, cat.nameKm) }}
                  </p>
                  <p class="text-[11px] text-base-content/55 tabular-nums">
                    {{ cat.quantity }} {{ t('dashboard.cupsSold') }}
                  </p>
                </div>
              </div>
              <span class="text-xs font-bold text-base-content tabular-nums shrink-0">
                {{ formatCentsUsd(cat.revenueCents) }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
