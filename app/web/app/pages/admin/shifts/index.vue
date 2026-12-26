<script setup lang="ts">
import { formatCentsUsd, formatDeltaCents } from '~/types/menu';
import type {
  ShiftListResponse,
  ShiftRecord,
  ZReportAggregateSummary,
} from '~/types/shift';

definePageMeta({
  layout: 'admin',
  middleware: 'admin',
  permission: 'shift:read',
});

const api = useApi();
const toast = useToast();
const { activeBranch, branches, loadBranches } = useActiveBranch();
const { currentShift, canManageShift, fetchCurrentShift } = useCurrentShift();
const { t } = useI18n();

const loading = ref(true);
const shifts = ref<ShiftRecord[]>([]);
const zReport = ref<ZReportAggregateSummary | null>(null);
const page = ref(1);
const totalPages = ref(1);
const total = ref(0);
const statusFilter = ref('');
const fromDate = ref('');
const toDate = ref('');

const openModalVisible = ref(false);
const movementTargetShift = ref<ShiftRecord | null>(null);
const closeTargetShift = ref<ShiftRecord | null>(null);
const detailShift = ref<ShiftRecord | null>(null);

const statusOptions = computed(() => [
  { label: t('shifts.allStatuses'), value: '' },
  { label: t('shifts.shiftOpen'), value: 'OPEN' },
  { label: t('shifts.shiftClosed'), value: 'CLOSED' },
]);

const hasActiveFilters = computed(
  () => Boolean(statusFilter.value || fromDate.value || toDate.value),
);

/** Sets the status filter pill and reloads from page 1. */
function setStatusFilter(value: string) {
  if (statusFilter.value === value) return;
  statusFilter.value = value;
  void loadShifts(1);
}

/** Formats an ISO timestamp into a concise local date/time string. */
function formatDateTime(value: string | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Loads paginated shift history and Z-report summary for the active branch and filters. */
async function loadShifts(targetPage = page.value) {
  loading.value = true;
  try {
    const res = await api<ShiftListResponse>('/shifts', {
      query: {
        page: targetPage,
        limit: 15,
        ...(activeBranch.value?.id
          ? { branchId: activeBranch.value.id }
          : {}),
        ...(statusFilter.value ? { status: statusFilter.value } : {}),
        ...(fromDate.value ? { from: `${fromDate.value}T00:00:00.000Z` } : {}),
        ...(toDate.value ? { to: `${toDate.value}T23:59:59.999Z` } : {}),
      },
    });
    shifts.value = res.data;
    zReport.value = res.summary;
    page.value = res.meta.page;
    totalPages.value = res.meta.totalPages;
    total.value = res.meta.total;

    if (detailShift.value) {
      detailShift.value =
        res.data.find((s) => s.id === detailShift.value?.id) ??
        detailShift.value;
    }
  } catch (err: unknown) {
    toast.error(getApiErrorMessage(err, t('common.requestFailed')));
  } finally {
    loading.value = false;
  }
}

/** Refreshes both the current cashier's active shift and the paginated history table. */
async function refreshAll() {
  await Promise.all([
    fetchCurrentShift(activeBranch.value?.id),
    loadShifts(page.value),
  ]);
}

/** Resets status and date filters and reloads from page 1. */
function resetFilters() {
  statusFilter.value = '';
  fromDate.value = '';
  toDate.value = '';
  void loadShifts(1);
}

watch(
  () => activeBranch.value?.id,
  () => {
    page.value = 1;
    void refreshAll();
  },
);

onMounted(async () => {
  if (branches.value.length === 0) {
    await loadBranches();
  }
  await refreshAll();
});
</script>

<template>
  <div class="w-full space-y-6">
    <!-- Page Header -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-base-content">
          {{ t('shifts.title') }}
        </h1>
        <p class="text-sm text-base-content/60 mt-0.5">
          {{ t('shifts.subtitle') }}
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
          v-if="canManageShift && !currentShift"
          variant="primary"
          size="sm"
          class="rounded-xl"
          icon="fa-solid fa-play text-xs"
          :disabled="!activeBranch"
          @click="openModalVisible = true"
        >
          {{ t('shifts.openShift') }}
        </UiButton>
      </div>
    </div>

    <!-- Ready-to-Open Prompt (when no shift is active) -->
    <section
      v-if="canManageShift && !currentShift"
      class="card w-full bg-base-100 border border-dashed border-base-300 rounded-2xl"
    >
      <div class="card-body p-5">
        <div
          class="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div class="flex items-center gap-3.5">
            <span
              class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"
            >
              <i class="fa-solid fa-cash-register text-lg" />
            </span>
            <div>
              <h2 class="text-base font-bold text-base-content">
                {{ t('shifts.readyToOpenTitle') }}
              </h2>
              <p class="text-xs text-base-content/65 mt-0.5">
                {{
                  activeBranch
                    ? t('shifts.readyToOpenDesc')
                    : t('shifts.noBranchSelected')
                }}
              </p>
            </div>
          </div>
          <UiButton
            variant="primary"
            size="sm"
            class="rounded-xl shrink-0"
            icon="fa-solid fa-play text-xs"
            :disabled="!activeBranch"
            @click="openModalVisible = true"
          >
            {{ t('shifts.openShift') }}
          </UiButton>
        </div>
      </div>
    </section>

    <!-- Active Open Shift Live Drawer Panel -->
    <section
      v-else-if="currentShift"
      class="card w-full bg-base-100 border border-success/40 shadow-xs rounded-2xl"
    >
      <div class="card-body p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <span
              class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-success/15 text-success"
            >
              <i class="fa-solid fa-cash-register text-sm" />
            </span>
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <h2 class="text-sm font-bold text-base-content">
                  {{ t('shifts.activeShiftTitle') }}
                </h2>
                <UiBadge variant="success" size="xs" dot pulse class="font-semibold">
                  {{ t('shifts.shiftOpen') }}
                </UiBadge>
              </div>
              <p class="text-xs text-base-content/60 truncate">
                {{ currentShift.branch.name }} ({{ currentShift.branch.code }}) ·
                {{ t('shifts.openedAt') }}:
                {{ formatDateTime(currentShift.openedAt) }}
              </p>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <div class="text-right pr-1">
              <p class="text-[11px] text-base-content/60 leading-none">
                {{ t('shifts.expectedCash') }}
              </p>
              <p class="text-xl font-bold text-primary tabular-nums mt-0.5">
                {{ formatCentsUsd(currentShift.summary.expectedCashCents) }}
              </p>
            </div>
            <div v-if="canManageShift" class="flex items-center gap-2">
              <UiButton
                variant="ghost"
                outline
                size="sm"
                class="rounded-xl"
                icon="fa-solid fa-money-bill-transfer text-xs"
                @click="movementTargetShift = currentShift"
              >
                {{ t('shifts.recordCashMovement') }}
              </UiButton>
              <UiButton
                variant="warning"
                size="sm"
                class="rounded-xl"
                icon="fa-solid fa-vault text-xs"
                @click="closeTargetShift = currentShift"
              >
                {{ t('shifts.reconcileShift') }}
              </UiButton>
            </div>
          </div>
        </div>

        <!-- Compact Inline Breakdown Bar -->
        <div
          class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-box bg-base-200/70 px-4 py-2.5 text-xs"
        >
          <div class="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <div class="flex items-center gap-1.5">
              <span class="text-base-content/60">{{ t('shifts.openingFloat') }}:</span>
              <span class="font-semibold tabular-nums">
                {{ formatCentsUsd(currentShift.summary.openingCashCents) }}
              </span>
            </div>
            <div class="flex items-center gap-1.5">
              <span class="text-base-content/60">{{ t('shifts.cashSales') }}:</span>
              <span class="font-semibold tabular-nums text-success">
                +{{ formatCentsUsd(currentShift.summary.cashSalesCents) }}
              </span>
            </div>
            <div class="flex items-center gap-1.5">
              <span class="text-base-content/60">{{ t('shifts.payIn') }}:</span>
              <span class="font-semibold tabular-nums text-success">
                +{{ formatCentsUsd(currentShift.summary.payInCents) }}
              </span>
            </div>
            <div class="flex items-center gap-1.5">
              <span class="text-base-content/60">{{ t('shifts.payOut') }}:</span>
              <span class="font-semibold tabular-nums text-warning">
                -{{ formatCentsUsd(currentShift.summary.payOutCents) }}
              </span>
            </div>
          </div>

          <button
            v-if="currentShift.cashMovements.length > 0"
            type="button"
            class="inline-flex items-center gap-1.5 text-xs text-base-content/70 hover:text-primary transition-colors cursor-pointer"
            @click="detailShift = currentShift"
          >
            <i class="fa-solid fa-receipt text-[11px]" />
            <span class="font-medium">
              {{ t('shifts.cashMovements') }} ({{ currentShift.cashMovements.length }})
            </span>
            <span class="text-base-content/50 hidden sm:inline truncate max-w-52">
              · {{ currentShift.cashMovements[0]?.type === 'PAY_IN' ? '+' : '-' }}{{ formatCentsUsd(currentShift.cashMovements[0]?.amountCents ?? 0) }}
              {{ currentShift.cashMovements[0]?.reason }}
            </span>
          </button>
        </div>
      </div>
    </section>

    <!-- Z-Report Aggregate Summary Stats (DaisyUI stats) -->
    <section
      v-if="zReport"
      class="stats stats-vertical lg:stats-horizontal w-full bg-base-100 border border-base-300/70 rounded-box shadow-xs"
    >
      <div class="stat">
        <div class="stat-figure text-primary">
          <i class="fa-solid fa-clock-rotate-left text-xl" />
        </div>
        <div class="stat-title">{{ t('shifts.totalShifts') }}</div>
        <div class="stat-value text-2xl tabular-nums">
          {{ zReport.totalShifts }}
        </div>
        <div class="stat-desc">
          {{
            t('shifts.openClosedSummary', {
              open: zReport.openShifts,
              closed: zReport.closedShifts,
            })
          }}
        </div>
      </div>

      <div class="stat">
        <div class="stat-figure text-success">
          <i class="fa-solid fa-sack-dollar text-xl" />
        </div>
        <div class="stat-title">{{ t('shifts.openingFloat') }}</div>
        <div class="stat-value text-2xl tabular-nums">
          {{ formatCentsUsd(zReport.totalOpeningCashCents) }}
        </div>
        <div class="stat-desc tabular-nums">
          {{ t('shifts.expectedCash') }}:
          {{ formatCentsUsd(zReport.totalExpectedCashCents) }}
        </div>
      </div>

      <div class="stat">
        <div class="stat-figure text-info">
          <i class="fa-solid fa-right-left text-xl" />
        </div>
        <div class="stat-title">{{ t('shifts.netMovements') }}</div>
        <div class="stat-value text-2xl tabular-nums">
          {{
            formatDeltaCents(
              zReport.totalPayInCents - zReport.totalPayOutCents,
            )
          }}
        </div>
        <div class="stat-desc tabular-nums">
          +{{ formatCentsUsd(zReport.totalPayInCents) }} / -{{
            formatCentsUsd(zReport.totalPayOutCents)
          }}
        </div>
      </div>

      <div class="stat">
        <div class="stat-figure text-warning">
          <i class="fa-solid fa-scale-balanced text-xl" />
        </div>
        <div class="stat-title">{{ t('shifts.variance') }}</div>
        <div
          class="stat-value text-2xl tabular-nums"
          :class="
            zReport.totalVarianceCents === 0
              ? 'text-success'
              : zReport.totalVarianceCents > 0
                ? 'text-info'
                : 'text-error'
          "
        >
          {{ formatDeltaCents(zReport.totalVarianceCents) }}
        </div>
        <div class="stat-desc tabular-nums">
          {{ t('shifts.countedCash') }}:
          {{ formatCentsUsd(zReport.totalCountedCashCents) }}
        </div>
      </div>
    </section>

    <!-- Filter Bar -->
    <section
      class="card w-full bg-base-100 border border-base-300/70 rounded-box"
    >
      <div class="card-body p-4">
        <div
          class="flex flex-col lg:flex-row lg:items-end justify-between gap-3"
        >
          <div role="tablist" class="tabs tabs-box tabs-sm self-start lg:self-end">
            <button
              v-for="opt in statusOptions"
              :key="opt.value"
              type="button"
              role="tab"
              class="tab"
              :class="{ 'tab-active': statusFilter === opt.value }"
              @click="setStatusFilter(opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>

          <div class="flex flex-wrap items-end gap-2.5">
            <div class="w-full sm:w-44">
              <FormInput
                v-model="fromDate"
                :label="t('shifts.filterFrom')"
                type="date"
                size="sm"
                @change="loadShifts(1)"
              />
            </div>

            <div class="w-full sm:w-44">
              <FormInput
                v-model="toDate"
                :label="t('shifts.filterTo')"
                type="date"
                size="sm"
                @change="loadShifts(1)"
              />
            </div>

            <UiButton
              v-if="hasActiveFilters"
              variant="ghost"
              outline
              size="sm"
              class="rounded-xl"
              icon="fa-solid fa-rotate-left text-xs"
              @click="resetFilters"
            >
              {{ t('shifts.resetFilters') }}
            </UiButton>
          </div>
        </div>
      </div>
    </section>

    <!-- Shift History & Z-Report Table -->
    <section
      class="card w-full bg-base-100 border border-base-300/70 rounded-2xl overflow-hidden"
    >
      <div class="overflow-x-auto w-full">
        <table class="table table-sm w-full">
          <thead>
            <tr class="bg-base-200/60 text-base-content/70">
              <th>{{ t('shifts.cashier') }}</th>
              <th>{{ t('shifts.branch') }}</th>
              <th>{{ t('shifts.openedAt') }} / {{ t('shifts.closedAt') }}</th>
              <th class="text-right">{{ t('shifts.openingFloat') }}</th>
              <th class="text-right">{{ t('shifts.netMovements') }}</th>
              <th class="text-right">{{ t('shifts.expectedCash') }}</th>
              <th class="text-right">{{ t('shifts.countedCash') }}</th>
              <th class="text-right">{{ t('shifts.variance') }}</th>
              <th>{{ t('common.status') }}</th>
              <th class="text-right">{{ t('common.actions') }}</th>
            </tr>
          </thead>

          <tbody>
            <tr v-if="loading">
              <td colspan="10" class="py-10 text-center text-base-content/60">
                <span class="loading loading-spinner loading-sm mr-2" />
                {{ t('common.loading') }}
              </td>
            </tr>

            <tr v-else-if="shifts.length === 0">
              <td colspan="10" class="py-10 text-center text-base-content/60">
                {{ t('common.noData') }}
              </td>
            </tr>

            <tr
              v-for="shift in shifts"
              v-else
              :key="shift.id"
              class="hover:bg-base-200/50 cursor-pointer transition-colors"
              @click="detailShift = shift"
            >
              <td>
                <p class="font-medium text-base-content">
                  {{ shift.cashier.name }}
                </p>
                <p class="text-[11px] text-base-content/55">
                  {{ shift.cashier.email }}
                </p>
              </td>
              <td>
                <UiBadge variant="ghost" size="sm" class="font-mono">
                  {{ shift.branch.code }}
                </UiBadge>
                <p class="text-xs text-base-content/70 mt-0.5">
                  {{ shift.branch.name }}
                </p>
              </td>
              <td class="text-xs">
                <p class="text-base-content">
                  {{ formatDateTime(shift.openedAt) }}
                </p>
                <p class="text-base-content/55">
                  {{ formatDateTime(shift.closedAt) }}
                </p>
              </td>
              <td class="text-right font-medium tabular-nums">
                {{ formatCentsUsd(shift.summary.openingCashCents) }}
              </td>
              <td class="text-right tabular-nums text-xs">
                <span
                  :class="
                    shift.summary.netCashMovementsCents > 0
                      ? 'text-success'
                      : shift.summary.netCashMovementsCents < 0
                        ? 'text-warning'
                        : 'text-base-content/60'
                  "
                >
                  {{ formatDeltaCents(shift.summary.netCashMovementsCents) }}
                </span>
              </td>
              <td class="text-right font-semibold tabular-nums">
                {{ formatCentsUsd(shift.summary.expectedCashCents) }}
              </td>
              <td class="text-right tabular-nums">
                {{
                  shift.countedCashCents !== null
                    ? formatCentsUsd(shift.countedCashCents)
                    : '—'
                }}
              </td>
              <td class="text-right">
                <ShiftsVarianceBadge :cents="shift.summary.varianceCents" />
              </td>
              <td>
                <UiBadge
                  :variant="shift.status === 'OPEN' ? 'success' : 'ghost'"
                  size="sm"
                  :dot="shift.status === 'OPEN'"
                >
                  {{
                    shift.status === 'OPEN'
                      ? t('shifts.shiftOpen')
                      : t('shifts.shiftClosed')
                  }}
                </UiBadge>
              </td>
              <td class="text-right" @click.stop>
                <div class="inline-flex items-center gap-1">
                  <button
                    type="button"
                    class="btn btn-ghost btn-xs rounded-lg"
                    :title="t('shifts.viewDetails')"
                    @click="detailShift = shift"
                  >
                    <i class="fa-solid fa-receipt text-xs" />
                  </button>
                  <button
                    v-if="canManageShift && shift.status === 'OPEN'"
                    type="button"
                    class="btn btn-ghost btn-xs rounded-lg text-info"
                    :title="t('shifts.recordCashMovement')"
                    @click="movementTargetShift = shift"
                  >
                    <i class="fa-solid fa-money-bill-transfer text-xs" />
                  </button>
                  <button
                    v-if="canManageShift && shift.status === 'OPEN'"
                    type="button"
                    class="btn btn-ghost btn-xs rounded-lg text-warning"
                    :title="t('shifts.reconcileShift')"
                    @click="closeTargetShift = shift"
                  >
                    <i class="fa-solid fa-vault text-xs" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Pagination Footer -->
      <div
        v-if="totalPages > 1"
        class="flex items-center justify-between px-4 py-3 border-t border-base-200 text-xs text-base-content/70"
      >
        <span>
          {{ t('shifts.pageOf', { page, totalPages }) }} ({{ total }})
        </span>
        <div class="join">
          <button
            type="button"
            class="join-item btn btn-xs btn-ghost"
            :disabled="page <= 1 || loading"
            @click="loadShifts(page - 1)"
          >
            {{ t('shifts.previous') }}
          </button>
          <button
            type="button"
            class="join-item btn btn-xs btn-ghost"
            :disabled="page >= totalPages || loading"
            @click="loadShifts(page + 1)"
          >
            {{ t('shifts.next') }}
          </button>
        </div>
      </div>
    </section>

    <!-- Z-Report Details Modal -->
    <dialog class="modal" :class="{ 'modal-open': Boolean(detailShift) }">
      <div
        v-if="detailShift"
        class="modal-box rounded-2xl max-w-lg border border-base-300/80 shadow-xl"
      >
        <div class="flex items-start justify-between gap-3 mb-4">
          <div>
            <h3 class="text-base font-bold text-base-content">
              {{ t('shifts.shiftDetails') }}
            </h3>
            <p class="text-xs text-base-content/60">
              {{ detailShift.branch.name }} · {{ detailShift.cashier.name }}
            </p>
          </div>
          <button
            type="button"
            class="btn btn-ghost btn-xs btn-square"
            @click="detailShift = null"
          >
            <i class="fa-solid fa-xmark" />
          </button>
        </div>

        <div class="space-y-4 text-sm">
          <div
            class="rounded-2xl bg-base-200/70 border border-base-300/70 p-4 space-y-2"
          >
            <div class="flex justify-between">
              <span class="text-base-content/70">{{
                t('shifts.openedAt')
              }}</span>
              <span>{{ formatDateTime(detailShift.openedAt) }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-base-content/70">{{
                t('shifts.closedAt')
              }}</span>
              <span>{{ formatDateTime(detailShift.closedAt) }}</span>
            </div>
            <div class="divider my-1" />
            <div class="flex justify-between">
              <span class="text-base-content/70">{{
                t('shifts.openingFloat')
              }}</span>
              <span class="tabular-nums">{{
                formatCentsUsd(detailShift.summary.openingCashCents)
              }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-base-content/70">{{
                t('shifts.cashSales')
              }}</span>
              <span class="tabular-nums text-success"
                >+{{ formatCentsUsd(detailShift.summary.cashSalesCents) }}</span
              >
            </div>
            <div class="flex justify-between">
              <span class="text-base-content/70">{{
                t('shifts.cashRefunds')
              }}</span>
              <span class="tabular-nums text-error"
                >-{{
                  formatCentsUsd(detailShift.summary.cashRefundsCents)
                }}</span
              >
            </div>
            <div class="flex justify-between">
              <span class="text-base-content/70">{{ t('shifts.payIn') }}</span>
              <span class="tabular-nums text-success"
                >+{{ formatCentsUsd(detailShift.summary.payInCents) }}</span
              >
            </div>
            <div class="flex justify-between">
              <span class="text-base-content/70">{{ t('shifts.payOut') }}</span>
              <span class="tabular-nums text-warning"
                >-{{ formatCentsUsd(detailShift.summary.payOutCents) }}</span
              >
            </div>
            <div class="divider my-1" />
            <div class="flex justify-between font-semibold">
              <span>{{ t('shifts.expectedCash') }}</span>
              <span class="tabular-nums text-primary">{{
                formatCentsUsd(detailShift.summary.expectedCashCents)
              }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-base-content/70">{{
                t('shifts.countedCash')
              }}</span>
              <span class="tabular-nums">{{
                detailShift.countedCashCents !== null
                  ? formatCentsUsd(detailShift.countedCashCents)
                  : '—'
              }}</span>
            </div>
            <div class="flex justify-between items-center">
              <span class="text-base-content/70">{{
                t('shifts.variance')
              }}</span>
              <ShiftsVarianceBadge :cents="detailShift.summary.varianceCents" />
            </div>
          </div>

          <div v-if="detailShift.notes" class="rounded-xl bg-base-200/50 p-3">
            <p class="text-xs font-semibold text-base-content/70 mb-1">
              {{ t('shifts.notes') }}
            </p>
            <p class="text-xs text-base-content/85 whitespace-pre-line">
              {{ detailShift.notes }}
            </p>
          </div>

          <div>
            <p class="text-xs font-semibold text-base-content/70 mb-2">
              {{ t('shifts.cashMovements') }} ({{
                detailShift.cashMovements.length
              }})
            </p>
            <p
              v-if="detailShift.cashMovements.length === 0"
              class="text-xs text-base-content/55"
            >
              {{ t('shifts.noCashMovements') }}
            </p>
            <div v-else class="space-y-2 max-h-52 overflow-y-auto">
              <div
                v-for="move in detailShift.cashMovements"
                :key="move.id"
                class="flex items-center justify-between gap-2 rounded-xl border border-base-300/70 px-3 py-2 text-xs"
              >
                <div class="min-w-0">
                  <p class="font-medium text-base-content truncate">
                    {{ move.reason }}
                  </p>
                  <p class="text-[11px] text-base-content/55">
                    {{ move.createdBy.name }} ·
                    {{ formatDateTime(move.createdAt) }}
                  </p>
                </div>
                <UiBadge
                  :variant="move.type === 'PAY_IN' ? 'success' : 'warning'"
                  size="sm"
                  class="tabular-nums shrink-0"
                >
                  {{ move.type === 'PAY_IN' ? '+' : '-'
                  }}{{ formatCentsUsd(move.amountCents) }}
                </UiBadge>
              </div>
            </div>
          </div>
        </div>

        <div class="modal-action mt-5 pt-4 border-t border-base-200 flex-wrap gap-2">
          <UiButton
            v-if="canManageShift && detailShift.status === 'OPEN'"
            variant="ghost"
            outline
            size="sm"
            class="rounded-xl"
            icon="fa-solid fa-money-bill-transfer text-xs"
            @click="
              movementTargetShift = detailShift;
              detailShift = null;
            "
          >
            {{ t('shifts.recordCashMovement') }}
          </UiButton>
          <UiButton
            v-if="canManageShift && detailShift.status === 'OPEN'"
            variant="warning"
            size="sm"
            class="rounded-xl"
            icon="fa-solid fa-vault text-xs"
            @click="
              closeTargetShift = detailShift;
              detailShift = null;
            "
          >
            {{ t('shifts.reconcileShift') }}
          </UiButton>
          <UiButton
            variant="ghost"
            size="sm"
            class="rounded-xl"
            @click="detailShift = null"
          >
            {{ t('common.close') }}
          </UiButton>
        </div>
      </div>

      <form method="dialog" class="modal-backdrop">
        <button type="button" @click="detailShift = null">
          {{ t('common.close') }}
        </button>
      </form>
    </dialog>

    <!-- Action Modals -->
    <ShiftsOpenShiftModal
      :open="openModalVisible"
      @close="openModalVisible = false"
      @opened="refreshAll"
    />
    <ShiftsCashMovementModal
      :open="Boolean(movementTargetShift)"
      :shift="movementTargetShift"
      @close="movementTargetShift = null"
      @recorded="refreshAll"
    />
    <ShiftsCloseShiftModal
      :open="Boolean(closeTargetShift)"
      :shift="closeTargetShift"
      @close="closeTargetShift = null"
      @closed="refreshAll"
    />
  </div>
</template>
