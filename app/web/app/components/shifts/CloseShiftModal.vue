<script setup lang="ts">
import { dollarsToCents, formatCentsUsd } from '~/types/menu';
import type { ShiftRecord } from '~/types/shift';

const props = defineProps<{
  open: boolean;
  shift: ShiftRecord | null;
}>();

const emit = defineEmits<{
  close: [];
  closed: [shift: ShiftRecord];
}>();

const { closeShift } = useCurrentShift();
const toast = useToast();
const { t } = useI18n();

const countedCash = ref('');
const notes = ref('');
const submitting = ref(false);
const errorMsg = ref('');

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen && props.shift) {
      countedCash.value = '';
      notes.value = props.shift.notes ?? '';
      errorMsg.value = '';
    }
  },
);

/** Fills the counted cash input with the exact expected drawer balance. */
function fillExpectedCash() {
  if (!props.shift) return;
  countedCash.value = (props.shift.summary.expectedCashCents / 100).toFixed(2);
}

const parsedCountedCents = computed<number | null>(() => {
  if (countedCash.value === '' || countedCash.value === null) return null;
  const parsed = Number(countedCash.value);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return dollarsToCents(parsed);
});

const liveVarianceCents = computed<number | null>(() => {
  if (!props.shift || parsedCountedCents.value === null) return null;
  return parsedCountedCents.value - props.shift.summary.expectedCashCents;
});

/** Submits counted cash and closes the shift with drawer reconciliation. */
async function handleSubmit() {
  if (!props.shift) return;

  if (parsedCountedCents.value === null) {
    errorMsg.value = t('shifts.invalidAmount');
    return;
  }

  submitting.value = true;
  errorMsg.value = '';
  try {
    const closed = await closeShift(props.shift.id, {
      countedCashCents: parsedCountedCents.value,
      notes: notes.value,
    });
    toast.success(t('shifts.shiftClosedSuccess'));
    emit('closed', closed);
    emit('close');
  } catch (err: unknown) {
    errorMsg.value = getApiErrorMessage(err, t('common.requestFailed'));
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <dialog class="modal" :class="{ 'modal-open': open }">
    <div
      class="modal-box rounded-2xl max-w-lg border border-base-300/80 shadow-xl"
    >
      <div class="flex items-start justify-between gap-3 mb-4">
        <div class="flex items-center gap-3">
          <span
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning/15 text-warning"
          >
            <i class="fa-solid fa-vault text-base" />
          </span>
          <div>
            <h3 class="text-base font-bold text-base-content">
              {{ t('shifts.reconcileShift') }}
            </h3>
            <p v-if="shift" class="text-xs text-base-content/60">
              {{ shift.branch.name }} · {{ shift.cashier.name }}
            </p>
          </div>
        </div>
        <button
          type="button"
          class="btn btn-ghost btn-xs btn-square"
          :disabled="submitting"
          @click="emit('close')"
        >
          <i class="fa-solid fa-xmark" />
        </button>
      </div>

      <form v-if="shift" class="space-y-4" @submit.prevent="handleSubmit">
        <div
          v-if="errorMsg"
          class="alert alert-error text-xs py-2.5 rounded-xl"
        >
          <i class="fa-solid fa-circle-exclamation" />
          <span>{{ errorMsg }}</span>
        </div>

        <!-- Drawer Breakdown -->
        <div
          class="rounded-2xl bg-base-200/70 border border-base-300/70 p-4 space-y-2 text-sm"
        >
          <div class="flex items-center justify-between">
            <span class="text-base-content/70">{{
              t('shifts.openingFloat')
            }}</span>
            <span class="font-medium tabular-nums">{{
              formatCentsUsd(shift.summary.openingCashCents)
            }}</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-base-content/70">{{
              t('shifts.cashSales')
            }}</span>
            <span class="font-medium tabular-nums text-success"
              >+{{ formatCentsUsd(shift.summary.cashSalesCents) }}</span
            >
          </div>
          <div class="flex items-center justify-between">
            <span class="text-base-content/70">{{
              t('shifts.cashRefunds')
            }}</span>
            <span class="font-medium tabular-nums text-error"
              >-{{ formatCentsUsd(shift.summary.cashRefundsCents) }}</span
            >
          </div>
          <div class="flex items-center justify-between">
            <span class="text-base-content/70">{{ t('shifts.payIn') }}</span>
            <span class="font-medium tabular-nums text-success"
              >+{{ formatCentsUsd(shift.summary.payInCents) }}</span
            >
          </div>
          <div class="flex items-center justify-between">
            <span class="text-base-content/70">{{ t('shifts.payOut') }}</span>
            <span class="font-medium tabular-nums text-warning"
              >-{{ formatCentsUsd(shift.summary.payOutCents) }}</span
            >
          </div>
          <div class="divider my-1" />
          <div class="flex items-center justify-between text-base font-bold">
            <span>{{ t('shifts.expectedCash') }}</span>
            <span class="tabular-nums text-primary">{{
              formatCentsUsd(shift.summary.expectedCashCents)
            }}</span>
          </div>
        </div>

        <div class="space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <label class="text-xs font-medium text-base-content/80">
              {{ t('shifts.countedCashUsd') }} <span class="text-error">*</span>
            </label>
            <button
              type="button"
              class="btn btn-ghost btn-xs rounded-lg text-primary"
              @click="fillExpectedCash"
            >
              <i class="fa-solid fa-wand-magic-sparkles text-[10px]" />
              {{ t('shifts.matchExpected') }}
              ({{ formatCentsUsd(shift.summary.expectedCashCents) }})
            </button>
          </div>
          <FormInput
            v-model="countedCash"
            type="number"
            step="0.01"
            min="0"
            placeholder="0.00"
            prefix="$"
            required
          />
        </div>

        <!-- Live Variance Preview -->
        <div
          class="flex items-center justify-between rounded-xl bg-base-200/50 border border-base-300/70 px-3.5 py-2.5 text-sm"
        >
          <span class="font-medium text-base-content/75">{{
            t('shifts.variance')
          }}</span>
          <ShiftsVarianceBadge :cents="liveVarianceCents" verbose />
        </div>

        <FormTextarea
          v-model="notes"
          :label="t('shifts.notes')"
          :rows="2"
          :placeholder="t('shifts.notesPlaceholder')"
        />

        <div class="modal-action mt-5 pt-4 border-t border-base-200">
          <UiButton
            type="button"
            variant="ghost"
            size="sm"
            class="rounded-xl"
            :disabled="submitting"
            @click="emit('close')"
          >
            {{ t('common.cancel') }}
          </UiButton>
          <UiButton
            type="submit"
            variant="warning"
            size="sm"
            class="rounded-xl"
            icon="fa-solid fa-lock text-xs"
            :loading="submitting"
          >
            {{ t('shifts.closeShift') }}
          </UiButton>
        </div>
      </form>
    </div>

    <form method="dialog" class="modal-backdrop">
      <button type="button" :disabled="submitting" @click="emit('close')">
        {{ t('common.close') }}
      </button>
    </form>
  </dialog>
</template>
