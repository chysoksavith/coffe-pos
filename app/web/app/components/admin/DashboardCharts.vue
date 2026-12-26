<script setup lang="ts">
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
  type ScriptableContext,
} from 'chart.js';
import { Bar, Line } from 'vue-chartjs';
import { formatCentsUsd } from '~/types/menu';
import type { DashboardSummary } from '~/types/order';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Tooltip,
  Legend,
  Filler,
);

const props = defineProps<{
  summary: DashboardSummary;
  days: number;
}>();

const { t, locale } = useI18n();

const salesChartData = computed(() => ({
  labels: props.summary.dailyTrend.map((d) => d.date.slice(5)),
  datasets: [
    {
      label: t('dashboard.revenueUsd'),
      data: props.summary.dailyTrend.map((d) =>
        Number((d.revenueCents / 100).toFixed(2)),
      ),
      borderColor: '#7c5338',
      borderWidth: 2.5,
      backgroundColor: (ctx: ScriptableContext<'line'>) => {
        const chart = ctx.chart;
        const { ctx: canvasCtx, chartArea } = chart;
        if (!chartArea) return 'rgba(124, 83, 56, 0.14)';
        const gradient = canvasCtx.createLinearGradient(
          0,
          chartArea.top,
          0,
          chartArea.bottom,
        );
        gradient.addColorStop(0, 'rgba(124, 83, 56, 0.28)');
        gradient.addColorStop(1, 'rgba(124, 83, 56, 0.0)');
        return gradient;
      },
      fill: true,
      tension: 0.42,
      pointRadius: 0,
      pointHitRadius: 14,
      pointHoverRadius: 5,
      pointHoverBackgroundColor: '#7c5338',
      pointHoverBorderColor: '#ffffff',
      pointHoverBorderWidth: 2,
    },
  ],
}));

const salesChartOptions = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  interaction: {
    mode: 'index' as const,
    intersect: false,
  },
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: 'rgba(24, 24, 27, 0.92)',
      padding: 10,
      cornerRadius: 10,
      displayColors: false,
      callbacks: {
        label: (ctx: { dataIndex: number; parsed: { y: number | null } }) => {
          const orders =
            props.summary.dailyTrend[ctx.dataIndex]?.ordersCount ?? 0;
          return `$${(ctx.parsed.y ?? 0).toFixed(2)} · ${orders}`;
        },
      },
    },
  },
  scales: {
    x: {
      grid: { display: false },
      border: { display: false },
      ticks: {
        maxRotation: 0,
        font: { size: 11 },
        color: 'rgba(120, 113, 108, 0.85)',
      },
    },
    y: {
      beginAtZero: true,
      border: { display: false },
      grid: { color: 'rgba(148, 163, 184, 0.16)' },
      ticks: {
        maxTicksLimit: 5,
        font: { size: 11 },
        color: 'rgba(120, 113, 108, 0.85)',
        callback: (value: string | number) => `$${value}`,
      },
    },
  },
}));

const CATEGORY_COLORS = ['#7c5338', '#a47148', '#c69c6d', '#d4a373', '#6b7280'];

const categoryChartData = computed(() => ({
  labels: props.summary.categoryBreakdown.map((c) =>
    locale.value === 'km' && c.nameKm ? c.nameKm : c.nameEn,
  ),
  datasets: [
    {
      label: t('dashboard.cupsSold'),
      data: props.summary.categoryBreakdown.map((c) => c.quantity),
      backgroundColor: props.summary.categoryBreakdown.map(
        (_, i) => CATEGORY_COLORS[i % CATEGORY_COLORS.length],
      ),
      borderRadius: { topLeft: 8, topRight: 8 },
      borderSkipped: false as const,
      maxBarThickness: 36,
    },
  ],
}));

const categoryChartOptions = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: 'rgba(24, 24, 27, 0.92)',
      padding: 10,
      cornerRadius: 10,
      displayColors: false,
      callbacks: {
        label: (ctx: { dataIndex: number; parsed: { y: number | null } }) => {
          const item = props.summary.categoryBreakdown[ctx.dataIndex];
          const rev = item ? formatCentsUsd(item.revenueCents) : '$0.00';
          return `${ctx.parsed.y ?? 0} ${t('dashboard.cupsSold')} (${rev})`;
        },
      },
    },
  },
  scales: {
    x: {
      grid: { display: false },
      border: { display: false },
      ticks: {
        font: { size: 11 },
        color: 'rgba(120, 113, 108, 0.85)',
      },
    },
    y: {
      beginAtZero: true,
      border: { display: false },
      grid: { color: 'rgba(148, 163, 184, 0.16)' },
      ticks: {
        precision: 0,
        maxTicksLimit: 4,
        font: { size: 11 },
        color: 'rgba(120, 113, 108, 0.85)',
      },
    },
  },
}));

const hasCategoryData = computed(
  () => props.summary.categoryBreakdown.length > 0,
);

/** Returns localized name for a top-selling product entry. */
function getProductLabel(item: {
  productNameEn: string;
  productNameKm: string | null;
}) {
  return locale.value === 'km' && item.productNameKm
    ? item.productNameKm
    : item.productNameEn;
}

/** Returns localized label for an order status. */
function getStatusLabel(status: string): string {
  if (status === 'COMPLETED') return t('orders.statusCompleted');
  if (status === 'VOIDED') return t('orders.statusVoided');
  return t('orders.statusRefunded');
}
</script>

<template>
  <div class="space-y-4">
    <!-- Row 1: Sales Trend (2/3) + Best-Selling Categories (1/3) -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div
        class="lg:col-span-2 rounded-2xl bg-base-100 border border-base-300/80 p-4 shadow-xs flex flex-col"
      >
        <div class="mb-3">
          <h2 class="text-sm font-bold text-base-content">
            {{ t('dashboard.salesTrendTitle', { days }) }}
          </h2>
          <p class="text-xs text-base-content/60 mt-0.5">
            {{
              t('dashboard.periodSummary', {
                amount: formatCentsUsd(summary.kpis.periodRevenueCents),
                count: summary.kpis.periodOrdersCount,
              })
            }}
          </p>
        </div>

        <div class="h-60 w-full">
          <Line :data="salesChartData" :options="salesChartOptions" />
        </div>
      </div>

      <div
        class="rounded-2xl bg-base-100 border border-base-300/80 p-4 shadow-xs flex flex-col"
      >
        <div class="mb-3">
          <h2 class="text-sm font-bold text-base-content">
            {{ t('dashboard.categorySalesTitle') }}
          </h2>
          <p class="text-xs text-base-content/60 mt-0.5">
            {{ t('dashboard.categorySalesSubtitle') }}
          </p>
        </div>

        <div v-if="hasCategoryData" class="h-60 w-full">
          <Bar :data="categoryChartData" :options="categoryChartOptions" />
        </div>
        <div
          v-else
          class="h-60 flex flex-col items-center justify-center text-center text-xs text-base-content/55 gap-2"
        >
          <i class="fa-solid fa-chart-column text-2xl opacity-40" />
          <span>{{ t('dashboard.noSalesYet') }}</span>
        </div>
      </div>
    </div>

    <!-- Row 2: Top Selling Drinks (1/3) + Recent Orders (2/3) -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div
        class="rounded-2xl bg-base-100 border border-base-300/80 p-4 shadow-xs flex flex-col"
      >
        <h2 class="text-sm font-bold text-base-content mb-3">
          {{ t('dashboard.topProductsTitle') }}
        </h2>

        <div
          v-if="summary.topProducts.length === 0"
          class="flex-1 flex items-center justify-center text-xs text-base-content/55 py-6"
        >
          {{ t('dashboard.noSalesYet') }}
        </div>

        <div v-else class="space-y-2.5">
          <div
            v-for="(item, idx) in summary.topProducts"
            :key="item.productId"
            class="flex items-center justify-between gap-2"
          >
            <div class="flex items-center gap-2 min-w-0">
              <span
                class="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary text-[11px] font-bold"
              >
                {{ idx + 1 }}
              </span>
              <div class="min-w-0">
                <p class="text-xs font-semibold text-base-content truncate">
                  {{ getProductLabel(item) }}
                </p>
                <p class="text-[11px] text-base-content/55">
                  {{ item.quantity }} {{ t('dashboard.cupsSold') }}
                </p>
              </div>
            </div>
            <span class="text-xs font-bold text-base-content tabular-nums shrink-0">
              {{ formatCentsUsd(item.revenueCents) }}
            </span>
          </div>
        </div>
      </div>

      <div
        class="lg:col-span-2 rounded-2xl bg-base-100 border border-base-300/80 p-4 shadow-xs flex flex-col"
      >
        <div class="flex items-center justify-between gap-2 mb-3">
          <h2 class="text-sm font-bold text-base-content">
            {{ t('dashboard.recentOrdersTitle') }}
          </h2>
          <UiButton to="/admin/orders" variant="ghost" size="xs">
            {{ t('dashboard.viewAllOrders') }}
          </UiButton>
        </div>

        <div
          v-if="summary.recentOrders.length === 0"
          class="flex-1 flex items-center justify-center text-xs text-base-content/55 py-6"
        >
          {{ t('orders.empty') }}
        </div>

        <div v-else class="overflow-x-auto">
          <table class="table table-xs w-full">
            <thead>
              <tr class="text-[11px] uppercase text-base-content/60">
                <th>{{ t('orders.orderNumber') }}</th>
                <th>{{ t('orders.customer') }}</th>
                <th class="text-right">{{ t('pos.total') }}</th>
                <th>{{ t('common.status') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="order in summary.recentOrders" :key="order.id">
                <td class="font-mono font-bold text-primary">
                  {{ order.orderNumber }}
                </td>
                <td class="truncate max-w-[10rem]">
                  {{ order.customerName || t('pos.walkInDefault') }}
                </td>
                <td class="text-right font-bold tabular-nums">
                  {{ formatCentsUsd(order.totalCents) }}
                </td>
                <td>
                  <UiBadge
                    :variant="
                      order.status === 'COMPLETED'
                        ? 'success'
                        : order.status === 'VOIDED'
                          ? 'error'
                          : 'warning'
                    "
                    size="xs"
                  >
                    {{ getStatusLabel(order.status) }}
                  </UiBadge>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>
