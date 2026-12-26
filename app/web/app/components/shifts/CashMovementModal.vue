<script setup lang="ts">
import { dollarsToCents, formatCentsUsd } from '~/types/menu';
import type { CashMovementType, ShiftRecord } from '~/types/shift';

const props = defineProps<{
  open: boolean;
  shift: ShiftRecord | null;
}>();

const emit = defineEmits<{
  close: [];
  recorded: [shift: ShiftRecord];
}>();

const { addCashMovement } = useCurrentShift();
const toast = useToast();
const { t } = useI18n();

const type = ref<CashMovementType>('PAY_OUT');
const amount = ref('');
const reason = ref('');
const submitting = ref(false);
const errorMsg = ref('');

const quickReasons = computed(() =>
  type.value === 'PAY_OUT'
    ? [
        t('shifts.reasonIce'),
        t('shifts.reasonSupplies'),
        t('shifts.reasonSafeDrop'),
      ]
    : [t('shifts.reasonExtraChange'), t('shifts.reasonTopUp')],
);

const previewExpectedCents = computed<number | null>(() => {
  if (!props.shift) return null;
  const parsed = Number(amount.value);
  const amountCents = Number.isFinite(parsed) ? dollarsToCents(parsed) : 0;
  if (amountCents <= 0) return null;
  const delta = type.value === 'PAY_IN' ? amountCents : -amountCents;
  return props.shift.summary.expectedCashCents + delta;
});

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      type.value = 'PAY_OUT';
      amount.value = '';
      reason.value = '';
      errorMsg.value = '';
    }
  },
);

/** Validates and submits a petty cash PAY_IN or PAY_OUT record for the shift. */
async function handleSubmit() {
  if (!props.shift) return;

  const parsed = Number(amount.value);
  const amountCents = dollarsToCents(parsed);
  if (!Number.isFinite(parsed) || amountCents < 1) {
    errorMsg.value = t('shifts.invalidMovementAmount');
    return;
  }

  if (!reason.value.trim()) {
    errorMsg.value = t('shifts.reasonRequired');
    return;
  }

  submitting.value = true;
  errorMsg.value = '';
  try {
    const res = await addCashMovement(props.shift.id, {
      type: type.value,
      amountCents,
      reason: reason.value.trim(),
    });
    toast.success(t('shifts.cashMovementSuccess'));
    emit('recorded', res.shift);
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
    <div class="modal-box rounded-2xl max-w-md border border-base-300/80 shadow-xl">
      <div class="flex items-start justify-between gap-3 mb-4">
        <div class="flex items-center gap-3">
          <span
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-info/15 text-info"
          >
            <i class="fa-solid fa-money-bill-transfer text-base" />
          </span>
          <div>
            <h3 class="text-base font-bold text-base-content">
              {{ t('shifts.recordCashMovement') }}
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

      <form class="space-y-4" @submit.prevent="handleSubmit">
        <div
          v-if="errorMsg"
          class="alert alert-error text-xs py-2.5 rounded-xl"
        >
          <i class="fa-solid fa-circle-exclamation" />
          <span>{{ errorMsg }}</span>
        </div>

        <FormField :label="t('shifts.movementType')" required>
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              class="btn btn-sm rounded-xl"
              :class="
                type === 'PAY_IN'
                  ? 'btn-success'
                  : 'btn-ghost border border-base-300'
              "
              @click="type = 'PAY_IN'"
            >
              <i class="fa-solid fa-arrow-down text-xs" />
              {{ t('shifts.payIn') }}
            </button>
            <button
              type="button"
              class="btn btn-sm rounded-xl"
              :class="
                type === 'PAY_OUT'
                  ? 'btn-warning'
                  : 'btn-ghost border border-base-300'
              "
              @click="type = 'PAY_OUT'"
            >
              <i class="fa-solid fa-arrow-up text-xs" />
              {{ t('shifts.payOut') }}
            </button>
          </div>
        </FormField>

        <FormInput
          v-model="amount"
          :label="t('shifts.movementAmountUsd')"
          type="number"
          step="0.01"
          min="0.01"
          placeholder="5.00"
          prefix="$"
          required
        />

        <div>
          <FormInput
            v-model="reason"
            :label="t('shifts.movementReason')"
            :placeholder="t('shifts.movementReasonPlaceholder')"
            required
          />
          <div class="flex flex-wrap gap-1.5 mt-2">
            <button
              v-for="preset in quickReasons"
              :key="preset"
              type="button"
              class="btn btn-xs rounded-lg"
              :class="
                reason === preset
                  ? 'btn-neutral'
                  : 'btn-ghost border border-base-300'
              "
              @click="reason = preset"
            >
              {{ preset }}
            </button>
          </div>
        </div>

        <div
          v-if="previewExpectedCents !== null"
          class="flex items-center justify-between rounded-xl bg-base-200/60 border border-base-300/70 px-3.5 py-2.5 text-xs"
        >
          <span class="text-base-content/70 font-medium">
            {{ t('shifts.newExpectedCash') }}
          </span>
          <span class="font-bold text-primary tabular-nums text-sm">
            {{ formatCentsUsd(previewExpectedCents) }}
          </span>
        </div>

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
            variant="primary"
            size="sm"
            class="rounded-xl"
            icon="fa-solid fa-check text-xs"
            :loading="submitting"
          >
            {{ t('common.save') }}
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
