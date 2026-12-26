<script setup lang="ts">
import { formatCentsUsd } from '~/types/menu';

const { activeBranch, branches, loadBranches } = useActiveBranch();
const {
  currentShift,
  loading,
  canReadShift,
  canManageShift,
  fetchCurrentShift,
} = useCurrentShift();
const { isAdmin } = useAuth();
const { t } = useI18n();

const openModalVisible = ref(false);
const cashMovementModalVisible = ref(false);
const closeModalVisible = ref(false);

watch(
  () => activeBranch.value?.id,
  (branchId) => {
    if (branchId && canReadShift.value) {
      void fetchCurrentShift(branchId);
    }
  },
  { immediate: true },
);

onMounted(async () => {
  if (branches.value.length === 0) {
    await loadBranches();
  }
  if (activeBranch.value?.id && canReadShift.value) {
    await fetchCurrentShift(activeBranch.value.id);
  }
});

/** Closes DaisyUI dropdown by blurring the currently focused trigger element. */
function closeDropdown() {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
}

/** Opens the petty cash movement modal from the status indicator menu. */
function handleOpenMovement() {
  closeDropdown();
  cashMovementModalVisible.value = true;
}

/** Opens the close & reconcile modal from the status indicator menu. */
function handleOpenClose() {
  closeDropdown();
  closeModalVisible.value = true;
}
</script>

<template>
  <div v-if="canReadShift" class="flex items-center">
    <!-- Active Open Shift Indicator -->
    <div v-if="currentShift" class="dropdown dropdown-end">
      <button
        type="button"
        tabindex="0"
        class="btn btn-sm rounded-xl bg-success/10 hover:bg-success/20 border border-success/30 text-success gap-2 font-medium"
      >
        <span class="relative flex h-2 w-2">
          <span
            class="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75"
          />
          <span
            class="relative inline-flex rounded-full h-2 w-2 bg-success"
          />
        </span>
        <span class="text-xs font-semibold">{{ t('shifts.shiftOpen') }}</span>
        <span class="hidden md:inline text-xs opacity-80 tabular-nums">
          · {{ formatCentsUsd(currentShift.summary.expectedCashCents) }}
        </span>
        <i class="fa-solid fa-chevron-down text-[10px] opacity-70" />
      </button>

      <div
        tabindex="0"
        class="dropdown-content mt-2 w-64 rounded-2xl bg-base-100 border border-base-300 shadow-xl p-3 z-40 space-y-2.5"
      >
        <div class="px-1">
          <p class="text-xs font-semibold text-base-content">
            {{ t('shifts.activeShiftTitle') }}
          </p>
          <p class="text-[11px] text-base-content/60">
            {{ currentShift.branch.name }} ·
            {{ formatCentsUsd(currentShift.summary.expectedCashCents) }}
          </p>
        </div>

        <div class="divider my-0" />

        <div class="flex flex-col gap-1">
          <button
            v-if="canManageShift"
            type="button"
            class="btn btn-ghost btn-sm justify-start rounded-xl text-xs font-medium"
            @click="handleOpenMovement"
          >
            <i class="fa-solid fa-money-bill-transfer w-4 text-info" />
            {{ t('shifts.recordCashMovement') }}
          </button>
          <button
            v-if="canManageShift"
            type="button"
            class="btn btn-ghost btn-sm justify-start rounded-xl text-xs font-medium text-warning"
            @click="handleOpenClose"
          >
            <i class="fa-solid fa-vault w-4" />
            {{ t('shifts.reconcileShift') }}
          </button>
          <NuxtLink
            v-if="isAdmin"
            to="/admin/shifts"
            class="btn btn-ghost btn-sm justify-start rounded-xl text-xs font-medium"
            @click="closeDropdown"
          >
            <i class="fa-solid fa-clock-rotate-left w-4 text-base-content/70" />
            {{ t('shifts.manageShifts') }}
          </NuxtLink>
        </div>
      </div>
    </div>

    <!-- No Open Shift Indicator -->
    <button
      v-else
      type="button"
      class="btn btn-sm rounded-xl border border-warning/40 bg-warning/10 hover:bg-warning/20 text-warning gap-2"
      :disabled="loading || !canManageShift || !activeBranch"
      @click="openModalVisible = true"
    >
      <span class="h-2 w-2 rounded-full bg-warning" />
      <span class="text-xs font-semibold">{{ t('shifts.noOpenShift') }}</span>
      <UiBadge
        v-if="canManageShift && activeBranch"
        variant="warning"
        size="xs"
        class="hidden md:inline-flex font-semibold"
      >
        {{ t('shifts.openShift') }}
      </UiBadge>
    </button>

    <!-- Modals -->
    <ShiftsOpenShiftModal
      :open="openModalVisible"
      @close="openModalVisible = false"
    />
    <ShiftsCashMovementModal
      :open="cashMovementModalVisible"
      :shift="currentShift"
      @close="cashMovementModalVisible = false"
    />
    <ShiftsCloseShiftModal
      :open="closeModalVisible"
      :shift="currentShift"
      @close="closeModalVisible = false"
    />
  </div>
</template>
