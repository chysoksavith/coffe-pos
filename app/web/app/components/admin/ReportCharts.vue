<script setup lang="ts">
import {
  ArcElement,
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
import { Bar, Doughnut, Line } from 'vue-chartjs';
import { formatCentsUsd } from '~/types/menu';
import type { SalesSummaryReport } from '~/types/report';

ChartJS.register(
  ArcElement,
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
  summary: SalesSummaryReport;
}>();

const { t } = useI18n();
const paymentChartType = ref<'doughnut' | 'bar'>('doughnut');

const PAYMENT_COLORS: Record<string, string> = {
  CASH: '#16a34a',
  KHQR: '#7c5338',
  CARD: '#2563eb',
};

const revenueChartData = computed(() => ({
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
        const { ctx: canvasCtx, chartArea } = ctx.chart;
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
      tension: 0.38,
      pointRadius: props.summary.dailyTrend.length <= 14 ? 3 : 0,
      pointHitRadius: 14,
      pointHoverRadius: 5,
      pointBackgroundColor: '#7c5338',
      pointHoverBorderColor: '#ffffff',
      pointHoverBorderWidth: 2,
    },
  ],
}));

const revenueChartOptions = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  interaction: { mode: 'index' as const, intersect: false },
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: 'rgba(24, 24, 27, 0.92)',
      padding: 10,
      cornerRadius: 10,
      displayColors: false,
      callbacks: {
        label: (ctx: { dataIndex: number; parsed: { y: number | null } }) => {
          const point = props.summary.dailyTrend[ctx.dataIndex];
          const orders = point?.orderCount ?? 0;
          return `$${(ctx.parsed.y ?? 0).toFixed(2)} · ${orders} ${t('reports.orders')}`;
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

const hasPaymentData = computed(() =>
  props.summary.paymentBreakdown.some((p) => p.amountCents > 0),
);

const paymentChartData = computed(() => ({
  labels: props.summary.paymentBreakdown.map((p) => p.method),
  datasets: [
    {
      label: t('dashboard.revenueUsd'),
      data: props.summary.paymentBreakdown.map((p) =>
        Number((p.amountCents / 100).toFixed(2)),
      ),
      backgroundColor: props.summary.paymentBreakdown.map(
        (p) => PAYMENT_COLORS[p.method] ?? '#6b7280',
      ),
      borderWidth: 0,
      borderRadius: paymentChartType.value === 'bar' ? 8 : 0,
      maxBarThickness: 42,
    },
  ],
}));

const doughnutOptions = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  cutout: '64%',
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: 'rgba(24, 24, 27, 0.92)',
      padding: 10,
      cornerRadius: 10,
      callbacks: {
        label: (ctx: { dataIndex: number; parsed: number }) => {
          const item = props.summary.paymentBreakdown[ctx.dataIndex];
          return `${item?.method ?? ''}: $${ctx.parsed.toFixed(2)} (${item?.percentage ?? 0}%)`;
        },
      },
    },
  },
}));

const barOptions = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: 'rgba(24, 24, 27, 0.92)',
      padding: 10,
      cornerRadius: 10,
      callbacks: {
        label: (ctx: { dataIndex: number; parsed: { y: number | null } }) => {
          const item = props.summary.paymentBreakdown[ctx.dataIndex];
          return `$${(ctx.parsed.y ?? 0).toFixed(2)} (${item?.count ?? 0})`;
        },
      },
    },
  },
  scales: {
    x: {
      grid: { display: false },
      border: { display: false },
      ticks: { font: { size: 11 }, color: 'rgba(120, 113, 108, 0.85)' },
    },
    y: {
      beginAtZero: true,
      border: { display: false },
      grid: { color: 'rgba(148, 163, 184, 0.16)' },
      ticks: {
        maxTicksLimit: 4,
        font: { size: 11 },
        color: 'rgba(120, 113, 108, 0.85)',
        callback: (value: string | number) => `$${value}`,
      },
    },
  },
}));
</script>

<template>
  <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
    <!-- Revenue Trend (2/3) -->
    <div
      class="lg:col-span-2 rounded-2xl bg-base-100 border border-base-300/80 p-4 shadow-xs flex flex-col"
    >
      <div class="mb-3">
        <h2 class="text-sm font-bold text-base-content">
          {{ t('reports.revenueTrendTitle') }}
        </h2>
        <p class="text-xs text-base-content/60 mt-0.5">
          {{
            t('reports.revenueTrendSubtitle', {
              start: summary.range.startDate,
              end: summary.range.endDate,
            })
          }}
        </p>
      </div>

      <div class="h-64 w-full">
        <Line :data="revenueChartData" :options="revenueChartOptions" />
      </div>
    </div>

    <!-- Payment Method Breakdown (1/3) -->
    <div
      class="rounded-2xl bg-base-100 border border-base-300/80 p-4 shadow-xs flex flex-col"
    >
      <div class="flex items-start justify-between gap-2 mb-3">
        <div>
          <h2 class="text-sm font-bold text-base-content">
            {{ t('reports.paymentMixTitle') }}
          </h2>
          <p class="text-xs text-base-content/60 mt-0.5">
            {{ t('reports.paymentMixSubtitle') }}
          </p>
        </div>

        <div class="join bg-base-200/70 rounded-lg p-0.5 shrink-0">
          <button
            type="button"
            class="btn btn-xs rounded-md border-0"
            :class="
              paymentChartType === 'doughnut'
                ? 'btn-primary'
                : 'btn-ghost text-base-content/70'
            "
            @click="paymentChartType = 'doughnut'"
          >
            {{ t('reports.chartDoughnut') }}
          </button>
          <button
            type="button"
            class="btn btn-xs rounded-md border-0"
            :class="
              paymentChartType === 'bar'
                ? 'btn-primary'
                : 'btn-ghost text-base-content/70'
            "
            @click="paymentChartType = 'bar'"
          >
            {{ t('reports.chartBar') }}
          </button>
        </div>
      </div>

      <div v-if="hasPaymentData" class="h-44 w-full">
        <Doughnut
          v-if="paymentChartType === 'doughnut'"
          :data="paymentChartData"
          :options="doughnutOptions"
        />
        <Bar v-else :data="paymentChartData" :options="barOptions" />
      </div>
      <div
        v-else
        class="h-44 flex flex-col items-center justify-center text-center text-xs text-base-content/55 gap-2"
      >
        <i class="fa-solid fa-chart-pie text-2xl opacity-40" />
        <span>{{ t('reports.noDataInRange') }}</span>
      </div>

      <div class="mt-3 pt-3 border-t border-base-300/70 space-y-1.5">
        <div
          v-for="item in summary.paymentBreakdown"
          :key="item.method"
          class="flex items-center justify-between text-xs"
        >
          <div class="flex items-center gap-2">
            <span
              class="h-2.5 w-2.5 rounded-full shrink-0"
              :style="{ backgroundColor: PAYMENT_COLORS[item.method] ?? '#6b7280' }"
            />
            <span class="font-medium text-base-content">{{ item.method }}</span>
            <span class="text-base-content/55">({{ item.count }})</span>
          </div>
          <div class="flex items-center gap-2 tabular-nums">
            <span class="font-semibold text-base-content">
              {{ formatCentsUsd(item.amountCents) }}
            </span>
            <span class="text-base-content/55 w-10 text-right">
              {{ item.percentage }}%
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
